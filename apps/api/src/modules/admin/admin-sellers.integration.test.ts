import assert from 'node:assert/strict';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { zAdminSeller } from '@buybuild/contracts/schemas';
import type { StaffRole } from '@buybuild/contracts/types';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../app.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { ForbiddenError } from '../../platform/http/app-error.js';
import { erasedPhone } from '../identity/erased-phone.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { hasAnyStaffRole } from '../identity/staff-roles.js';
import { MaterialEnquiriesService } from '../orders/material-enquiries.service.js';
import { OrdersRepository } from '../orders/orders.repository.js';
import { SellerRepository } from '../seller/seller.repository.js';
import { SellerService } from '../seller/seller.service.js';
import { createAdminRouter } from './admin.routes.js';

/**
 * Staff phone shops whose buyers are waiting, so the list says how many each
 * has and since when. The shop's own number is for those roles only, and
 * nothing about a buyer is on it for anyone.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const BUYER = {
  name: 'Meera Kulkarni',
  phone: '+919800000901',
  message: 'Need forty bags by Friday',
};

test('waiting enquiries are counted per shop; its phone is not for finance, and no buyer is named', async (t) => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const queries: string[] = [];
  const db = drizzle(pg, { logger: { logQuery: (query) => void queries.push(query) } });
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[]) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;
  const user = (phone: string, name: string | null = null) =>
    one('insert into identity.users (phone, full_name) values ($1, $2) returning id', [
      phone,
      name,
    ]);
  const shop = async (phone: string, name: string) => {
    const owner = await user(phone);
    const application = await one(
      'insert into identity.seller_applications (user_id, reference_number) values ($1, $2) returning id',
      [owner, name],
    );
    return {
      owner,
      id: await one(
        'insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, $3) returning id',
        [owner, application, name],
      ),
    };
  };
  const busy = await shop('+919800000902', 'Busy Cement');
  const waiting = await shop('+919800000903', 'Waiting Steel');
  const answered = await shop('+919800000904', 'Answered Tiles');
  const closed = await shop('+919800000905', 'Closed Sand');
  await pg.query('update identity.users set phone = $2 where id = $1', [
    closed.owner,
    erasedPhone(closed.owner),
  ]);

  const buyer = await user(BUYER.phone, BUYER.name);
  const enquire = (sellerId: string, sku: string, status: string, at: string) =>
    pg.query(
      `insert into orders.material_enquiries (user_id, seller_id, sku_code, pincode, message, status, created_at)
       values ($1, $2, $3, '580020', $4, $5, $6)`,
      [buyer, sellerId, sku, BUYER.message, status, at],
    );
  await enquire(busy.id, 'A', 'new', '2026-12-20T10:00:00Z');
  await enquire(busy.id, 'B', 'new', '2026-12-18T10:00:00Z');
  await enquire(busy.id, 'C', 'called', '2026-12-01T10:00:00Z');
  await enquire(waiting.id, 'A', 'new', '2026-12-21T10:00:00Z');
  await enquire(answered.id, 'A', 'called', '2026-12-02T10:00:00Z');
  await enquire(answered.id, 'B', 'closed', '2026-12-03T10:00:00Z');

  const sellers = new SellerService(
    new SellerRepository(db as never),
    {} as never,
    undefined,
    undefined,
    undefined,
    new MaterialEnquiriesService(new OrdersRepository(db as never)),
  );
  // Signed in as whichever roles the cookie names.
  const identity = {
    requireStaffRole: async (token: string | undefined, allowed: readonly StaffRole[]) => {
      const staffRoles = (token ?? '').split('.') as StaffRole[];
      if (!hasAnyStaffRole(staffRoles, allowed))
        throw new ForbiddenError('STAFF_ROLE_REQUIRED', 'Not allowed');
      return { id: 'staff-1', staffRoles };
    },
  };
  const none = {} as never;
  const admin = createAdminRouter(
    none,
    identity as never,
    none,
    none,
    none,
    sellers,
    none,
    none,
    none,
    none,
  );
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const listFor = async (roles: string) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/admin/sellers`, {
      headers: { cookie: `${SESSION_COOKIE}=${roles}` },
    });
    assert.equal(response.status, 200, roles);
    const text = await response.text();
    for (const secret of [BUYER.name, BUYER.phone.slice(3), BUYER.message, buyer]) {
      assert.equal(text.includes(secret), false, `${roles} is sent the buyer's ${secret}`);
    }
    const rows = zAdminSeller.array().parse(JSON.parse(text));
    return { text, byName: new Map(rows.map((row) => [row.businessName, row])) };
  };

  queries.length = 0;
  const { byName } = await listFor('moderator');
  assert.equal(
    queries.filter((query) => query.includes('material_enquiries')).length,
    1,
    'one query for every shop',
  );
  assert.deepEqual(
    [...byName.values()]
      .map((row) => [row.businessName, row.newEnquiryCount, row.oldestNewEnquiryAt])
      .sort(),
    [
      ['Answered Tiles', 0, null],
      ['Busy Cement', 2, '2026-12-18T10:00:00.000Z'],
      ['Closed Sand', 0, null],
      ['Waiting Steel', 1, '2026-12-21T10:00:00.000Z'],
    ],
  );
  for (const roles of ['moderator', 'catalogue_ops', 'head_admin', 'finance.moderator']) {
    const seen = await listFor(roles);
    assert.equal(seen.byName.get('Busy Cement')!.ownerPhone, '+919800000902', roles);
    assert.equal(
      'ownerPhone' in seen.byName.get('Closed Sand')!,
      false,
      'a deleted account has no number',
    );
  }

  const finance = await listFor('finance');
  assert.equal(finance.byName.get('Busy Cement')!.newEnquiryCount, 2);
  assert.equal(finance.text.includes('ownerPhone'), false);
  assert.equal(finance.text.includes('98000009'), false);
});
