import assert from 'node:assert/strict';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { zAdminMembershipList } from '@buybuild/contracts/schemas';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../app.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { BillingRepository } from '../billing/billing.repository.js';
import { BillingService } from '../billing/billing.service.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { createAdminRouter } from './admin.routes.js';

/**
 * Staff's list of memberships, against real Postgres and the real migrations:
 * every store in one list, checkouts nobody finished left out, and only staff
 * who may look it up are shown it.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const NOW = new Date('2027-01-10T00:00:00Z');
const PAST = '2027-01-01T00:00:00Z';
const FUTURE = '2027-02-01T00:00:00Z';

async function withServer(
  run: (get: (query: string, as?: string) => Promise<Response>) => Promise<void>,
) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const addMember = async (
    phone: string,
    name: string,
    gateway: string,
    status: string,
    periodEnd: string | null,
    plan = 'viewer',
  ) => {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
      [phone, name],
    );
    await pg.query(
      `insert into billing.subscriptions
         (user_id, gateway_subscription_id, gateway, product_id, plan, status, price_paise, current_period_end)
       values ($1, $2, $3, $4, $5, $6, 49900, $7)`,
      [rows[0]!.id, `sub-${phone}`, gateway, gateway === 'cashfree' ? null : 'p', plan, status, periodEnd],
    );
  };
  await addMember('+919800000001', 'Asha Rao', 'cashfree', 'active', FUTURE);
  await addMember('+919800000002', 'Bala Iyer', 'play', 'cancelled', FUTURE);
  await addMember('+919800000003', 'Chitra Nair', 'apple', 'cancelled', PAST);
  await addMember('+919800000004', 'Dev Shah', 'apple', 'on_hold', FUTURE, 'owner');
  await addMember('+919800000005', 'Esha Pai', 'cashfree', 'pending', null);

  const billing = new BillingService(new BillingRepository(db as never), {} as never, () => NOW);
  const identity = {
    requireAdmin: async () => ({ id: 'admin-1' }),
    requireStaffRole: async (token: string | undefined) => {
      if (token === undefined) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      if (token !== 'support') throw new ForbiddenError('STAFF_ROLE_REQUIRED', 'Not allowed');
      return { id: 'staff-1' };
    },
  };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(none, identity as never, none, none, none, none, none, none, none, none, none, none, billing);
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    await run((query, as = 'support') =>
      fetch(`http://127.0.0.1:${address.port}/v1/admin/memberships${query}`, {
        headers: { cookie: `${SESSION_COOKIE}=${as}` },
      }),
    );
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('lists every store in the shape of the contract, leaving out unfinished checkouts', async () => {
  await withServer(async (get) => {
    const response = await get('');
    assert.equal(response.status, 200);
    const body = zAdminMembershipList.parse(await response.json());

    assert.deepEqual(
      body.rows.map((row) => row.gateway).sort(),
      ['apple', 'apple', 'cashfree', 'play'],
    );
    assert.equal(body.rows.some((row) => row.status === 'pending'), false);
    assert.equal(body.rows[0]!.pricePaise, 49_900);
  });
});

test('says who is paid up now: active, or cancelled with time left, not lapsed or on hold', async () => {
  await withServer(async (get) => {
    const body = zAdminMembershipList.parse(await (await get('')).json());
    const entitled = Object.fromEntries(body.rows.map((row) => [row.fullName, row.isEntitled]));

    assert.deepEqual(entitled, {
      'Asha Rao': true,
      'Bala Iyer': true,
      'Chitra Nair': false,
      'Dev Shah': false,
    });
  });
});

test('totals count each store and state, pending left out', async () => {
  await withServer(async (get) => {
    const { counts } = zAdminMembershipList.parse(await (await get('')).json());
    const total = counts.reduce((sum, row) => sum + row.count, 0);

    assert.equal(total, 4);
    assert.equal(counts.find((c) => c.gateway === 'apple' && c.status === 'on_hold')?.count, 1);
  });
});

test('filters by store, plan, status and a name or phone, and asks for pending by name', async () => {
  await withServer(async (get) => {
    const names = async (query: string) =>
      zAdminMembershipList
        .parse(await (await get(query)).json())
        .rows.map((row) => row.fullName)
        .sort();

    assert.deepEqual(await names('?gateway=apple'), ['Chitra Nair', 'Dev Shah']);
    assert.deepEqual(await names('?plan=owner'), ['Dev Shah']);
    assert.deepEqual(await names('?status=cancelled'), ['Bala Iyer', 'Chitra Nair']);
    assert.deepEqual(await names('?q=9800000001'), ['Asha Rao']);
    assert.deepEqual(await names('?q=bala'), ['Bala Iyer']);
    assert.deepEqual(await names('?status=pending'), ['Esha Pai']);
  });
});

test('an unknown filter value is a bad request, not a silent no-filter', async () => {
  await withServer(async (get) => {
    assert.equal((await get('?gateway=paypal')).status, 400);
  });
});

test('only staff who may look members up see it: signed out 401, other staff 403', async () => {
  await withServer(async (get) => {
    assert.equal((await get('', 'moderator')).status, 403);
    const signedOut = await fetch(
      `${(await get('')).url.split('/v1')[0]}/v1/admin/memberships`,
    );
    assert.equal(signedOut.status, 401);
  });
});
