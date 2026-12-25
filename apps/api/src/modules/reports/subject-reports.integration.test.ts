import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import pino from 'pino';

import { ProductReportsRepository } from '../catalogue/product-reports.repository.js';
import { ProviderReportsRepository } from '../trades/provider-reports.repository.js';
import { eraseSellerAccount } from '../seller/account-erasure.js';
import { SellerReportsRepository } from '../seller/seller-reports.repository.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { SubjectReportsService, createSubjectReportsRouter } from './subject-reports.js';

/** Material and business reports against real migrations, where one-open-report-per-person lives. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000240;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [
      `+91${(phone += 1)}`,
    ])).rows[0]!.id;

  const owner = await user();
  await pg.query(`insert into catalogue.brands (slug, name) values ('ultratech', 'UltraTech')`);
  const skuId = (await pg.query<{ id: string }>(
    `insert into catalogue.skus (sku_code, name, category, brand, unit)
     values ('mat-101', 'UltraTech Cement', 'cement', 'ultratech', 'bag') returning id`,
  )).rows[0]!.id;
  const providerId = (await pg.query<{ id: string }>(
    `insert into trades.providers
       (listing_code, posted_by_user_id, status, business_name, category, locality, city, published_at, is_verified)
     values ('SRV-2026-000001', $1, 'published', 'Hubli Plumbing Works', 'plumbers', 'Deshpande Nagar', 'Dharwad', now(), true)
     returning id`,
    [owner],
  )).rows[0]!.id;

  const audit: { action: string; subjectId: string }[] = [];
  const record = async (entry: { action: string; subjectId: string }) => {
    audit.push(entry);
  };
  return {
    pg,
    user,
    owner,
    skuId,
    providerId,
    audit,
    materials: new SubjectReportsService('material', new ProductReportsRepository(db as never), { record }),
    providers: new SubjectReportsService('provider', new ProviderReportsRepository(db as never), { record }),
  };
}

test('a material report is received once per person, and staff dismiss it', async () => {
  const { user, skuId, materials, audit } = await setup();
  const buyer = await user();
  const admin = await user();

  assert.equal((await materials.report('mat-101', buyer, { reason: 'wrong_info', note: '  wrong grade  ' })).status, 'received');
  assert.equal((await materials.report('mat-101', buyer, { reason: 'abusive' })).status, 'already_reported');
  await assert.rejects(materials.report('mat-404', buyer, { reason: 'abusive' }), { code: 'MATERIAL_NOT_FOUND' });

  const [open] = await materials.openReports();
  assert.equal(open?.subjectType, 'material');
  assert.equal(open?.code, 'mat-101');
  assert.equal(open?.name, 'UltraTech Cement');
  assert.deepEqual(open?.reasons, { wrong_info: 1, not_genuine: 0, abusive: 0 });
  assert.deepEqual(open?.notes, ['wrong grade']);

  assert.equal((await materials.resolve({ subjectId: skuId, decision: 'dismiss' }, admin)).reportsClosed, 1);
  assert.deepEqual(await materials.openReports(), []);
  assert.equal(audit[0]?.action, 'material.reports_dismissed');
  await assert.rejects(materials.resolve({ subjectId: skuId, decision: 'dismiss' }, admin), { code: 'NO_OPEN_REPORTS' });
});

test('taking a material down needs a reason and takes it out of the catalogue', async () => {
  const { pg, user, skuId, materials } = await setup();
  const admin = await user();
  await materials.report('mat-101', await user(), { reason: 'not_genuine' });

  await assert.rejects(materials.resolve({ subjectId: skuId, decision: 'take_down' }, admin), {
    code: 'TAKE_DOWN_REASON_REQUIRED',
  });
  await materials.resolve({ subjectId: skuId, decision: 'take_down', reason: 'Counterfeit brand on the bags' }, admin);

  const { rows } = await pg.query<{ is_active: boolean }>(`select is_active from catalogue.skus where id = $1`, [skuId]);
  assert.equal(rows[0]?.is_active, false);
  await assert.rejects(materials.report('mat-101', await user(), { reason: 'abusive' }), { code: 'MATERIAL_NOT_FOUND' });
});

test('a business cannot be reported by its owner; a take-down pauses it and keeps its verified mark', async () => {
  const { pg, user, owner, providerId, providers, audit } = await setup();
  const buyer = await user();
  const admin = await user();

  await assert.rejects(providers.report('SRV-2026-000001', owner, { reason: 'abusive' }), { code: 'CANNOT_REPORT_OWN_PAGE' });
  assert.equal((await providers.report('SRV-2026-000001', buyer, { reason: 'abusive' })).status, 'received');
  assert.equal((await providers.report('SRV-2026-000001', buyer, { reason: 'abusive' })).status, 'already_reported');
  assert.equal((await providers.openReports())[0]?.name, 'Hubli Plumbing Works');

  await providers.resolve({ subjectId: providerId, decision: 'take_down', reason: 'Threatening customers on calls' }, admin);
  const { rows } = await pg.query<{ status: string; is_verified: boolean; reviewer_feedback: string }>(
    `select status, is_verified, reviewer_feedback from trades.providers where id = $1`,
    [providerId],
  );
  assert.deepEqual(rows[0], { status: 'paused', is_verified: true, reviewer_feedback: 'Threatening customers on calls' });
  assert.equal(audit[0]?.action, 'provider.taken_down');
  // Paused, it can no longer be reported.
  await assert.rejects(providers.report('SRV-2026-000001', await user(), { reason: 'abusive' }), { code: 'PROVIDER_NOT_FOUND' });
});

test('the HTTP edge: reporting needs a session, the queue and resolving need an admin', async () => {
  const { user, providers, providerId } = await setup();
  const buyer = await user();
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (token !== 'buyer' && token !== 'admin') throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      return { id: buyer };
    },
    requireAdmin: async (token: string | undefined) => {
      if (token !== 'admin') throw new ForbiddenError('FORBIDDEN', 'Admins only');
      return { id: buyer };
    },
  };
  const app = express();
  app.use(express.json());
  app.use('/v1/providers', createSubjectReportsRouter('/:code/reports', providers, identity as never));
  app.use(createErrorHandler(pino({ level: 'silent' })));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const call = (path: string, method: string, body: unknown, as?: string) =>
    fetch(`http://127.0.0.1:${address.port}/v1/providers${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(as ? { cookie: `${SESSION_COOKIE}=${as}` } : {}) },
    });

  try {
    const report = { reason: 'abusive' };
    assert.equal((await call('/SRV-2026-000001/reports', 'POST', report)).status, 401);
    assert.equal((await call('/SRV-2026-000001/reports', 'POST', { reason: 'spam' }, 'buyer')).status, 400);
    assert.equal((await call('/SRV-2026-000001/reports', 'POST', report, 'buyer')).status, 201);
    const again = await call('/SRV-2026-000001/reports', 'POST', report, 'buyer');
    assert.deepEqual(await again.json(), { status: 'already_reported' });

    assert.equal((await call('/admin/reports', 'GET', undefined, 'buyer')).status, 403);
    const resolve = { subjectId: providerId, decision: 'dismiss' };
    assert.equal((await call('/admin/reports/resolve', 'POST', resolve, 'buyer')).status, 403);
    const queue = await call('/admin/reports', 'GET', undefined, 'admin');
    assert.equal(((await queue.json()) as unknown[]).length, 1);
    assert.equal((await call('/admin/reports/resolve', 'POST', resolve, 'admin')).status, 200);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

async function shop(pg: PGlite, userId: string, name: string) {
  const application = (await pg.query<{ id: string }>(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, $2) returning id`,
    [userId, `APP-${name}`],
  )).rows[0]!.id;
  return (await pg.query<{ id: string }>(
    `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, $3) returning id`,
    [userId, application, name],
  )).rows[0]!.id;
}

test('a shop is reported once per person, never by its owner; a take-down suspends it', async () => {
  const { pg, user, owner, audit } = await setup();
  let logDown = false;
  const log = async (entry: unknown) => void audit.push(entry as never);
  const shops = new SubjectReportsService('seller', new SellerReportsRepository(drizzle(pg) as never), {
    record: log,
    recordBefore: async (entry) => {
      if (logDown) throw new Error('audit is down');
      await log(entry);
    },
  });
  const sellerId = await shop(pg, owner, 'Hubli Building Mart');
  const gone = await user();
  const goneShop = await shop(pg, gone, 'Gone Traders');
  await pg.query(`update identity.users set disabled_at = now() where id = $1`, [gone]);
  const buyer = await user();
  const admin = await user();

  for (const bad of ['admin', '11111111-1111-4111-8111-111111111111', goneShop]) {
    await assert.rejects(shops.report(bad, buyer, { reason: 'abusive' }), { code: 'SELLER_NOT_FOUND' });
  }
  await assert.rejects(shops.report(sellerId, owner, { reason: 'abusive' }), { code: 'CANNOT_REPORT_OWN_PAGE' });
  assert.equal((await shops.report(sellerId, buyer, { reason: 'not_genuine' })).status, 'received');
  assert.equal((await shops.report(sellerId, buyer, { reason: 'abusive' })).status, 'already_reported');

  const [open] = await shops.openReports();
  assert.deepEqual(
    [open?.subjectType, open?.subjectId, open?.code, open?.name],
    ['seller', sellerId, sellerId, 'Hubli Building Mart'],
  );

  const takeDown = { subjectId: sellerId, decision: 'take_down', reason: 'Takes money and never delivers' } as const;
  // As an admin's own suspension: no log, no suspension.
  logDown = true;
  await assert.rejects(shops.resolve(takeDown, admin), { code: 'AUDIT_UNAVAILABLE' });
  const before = await pg.query(`select status from identity.sellers where id = $1`, [sellerId]);
  assert.deepEqual(before.rows, [{ status: 'active' }]);
  logDown = false;
  await shops.resolve(takeDown, admin);
  // Done already: nothing to close, and no second line in the log.
  const logged = audit.length;
  await assert.rejects(shops.resolve(takeDown, admin), { code: 'NO_OPEN_REPORTS' });
  assert.equal(audit.length, logged);
  const { rows } = await pg.query(`select status from identity.sellers where id = $1`, [sellerId]);
  assert.deepEqual(rows, [{ status: 'suspended' }]);
  // The same entry an admin's own suspension leaves.
  assert.equal(audit.at(-1)?.action, 'seller.suspended');
  await assert.rejects(shops.report(sellerId, await user(), { reason: 'abusive' }), { code: 'SELLER_NOT_FOUND' });
});

test('erasing an account removes the reports it made and closes those about its shop', async () => {
  const { pg, user, owner } = await setup();
  const db = drizzle(pg);
  const store = new SellerReportsRepository(db as never);
  const mine = await shop(pg, owner, 'Leaving Traders');
  const other = await shop(pg, await user(), 'Staying Traders');
  const buyer = await user();
  await store.report({ code: mine, reporterUserId: buyer, reason: 'abusive', note: 'about the one leaving' });
  await store.report({ code: other, reporterUserId: owner, reason: 'abusive', note: 'made by the one leaving' });
  await store.report({ code: other, reporterUserId: buyer, reason: 'wrong_info', note: null });

  await eraseSellerAccount(db as never, owner);
  await eraseSellerAccount(db as never, owner);

  assert.deepEqual((await store.listOpen()).map((row) => row.subjectId), [other]);
  const { rows } = await pg.query<{ reporter_user_id: string; open: boolean }>(
    `select reporter_user_id, resolved_at is null as open from identity.seller_reports order by open`,
  );
  assert.deepEqual(rows, [{ reporter_user_id: buyer, open: false }, { reporter_user_id: buyer, open: true }]);
});
