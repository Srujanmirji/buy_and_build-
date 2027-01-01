import assert from 'node:assert/strict';
import test from 'node:test';

import { startStaffApp } from '../../test-support/staff-app.js';

/**
 * Money and role changes need a sign-in from the last 30 minutes: the whole
 * app, its real identity service and real migrations.
 */
const ADMIN = 'token-admin';
const ORD = 'ORD-2026-000901';

/** Everything the app stores, as one value per table. Sessions move on any authenticated call. */
async function fingerprint(pg: Awaited<ReturnType<typeof startStaffApp>>['pg']) {
  const { rows: tables } = await pg.query<{ name: string }>(
    `select quote_ident(schemaname) || '.' || quote_ident(tablename) as name from pg_tables
     where schemaname not in ('pg_catalog', 'information_schema', 'drizzle')
       and (schemaname, tablename) <> ('identity', 'sessions') order by 1`,
  );
  const sql = tables
    .map(
      ({ name }) =>
        `select '${name}' as name, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as hash from ${name} t`,
    )
    .join(' union all ');
  const { rows } = await pg.query<{ name: string; hash: string }>(sql);
  return Object.fromEntries(rows.map((row) => [row.name, row.hash]));
}

test('every money and role route wants a sign-in from the last 30 minutes', async (t) => {
  const { age, call, identity, ids, pg } = await startStaffApp(t);
  const buyer = (
    await pg.query<{ id: string }>(`select id from identity.users where full_name = 'Person buyer'`)
  ).rows[0]!.id;
  const unapplied = crypto.randomUUID();

  const routes: [method: string, path: string, body?: object][] = [
    ['PUT', `/v1/admin/users/${buyer}/staff-roles`, { staffRoles: ['support'] }],
    ['POST', `/v1/admin/users/${buyer}/role`, { verifier: true }],
    ['POST', `/v1/admin/users/${buyer}/driver`, { driver: true }],
    ['POST', `/v1/admin/users/${buyer}/disabled`, { isDisabled: false }],
    ['POST', '/v1/admin/payouts', { sellerId: ids.sellerId, reference: 'UTR-1' }],
    ['POST', '/v1/admin/payouts/settings', { holdDays: 3 }],
    ['POST', `/v1/admin/orders/${ORD}/refunds`, { amountPaise: 100, reason: 'Damaged bag' }],
    ['POST', `/v1/admin/unapplied-payments/${unapplied}/refund`],
    ['POST', `/v1/admin/unapplied-payments/${unapplied}/resolve`, { note: 'Returned by hand' }],
    ['PUT', '/v1/admin/premium', { isEnabled: false }],
    ['PUT', '/v1/admin/ordering', { isOpen: false }],
    ['PATCH', `/v1/admin/sellers/${ids.sellerId}/commission`, { commissionBp: 250 }],
    ['PATCH', '/v1/referral/admin/settings', { isRedemptionPaused: true }],
    ['PATCH', '/v1/referral/admin/agents/BNBAUDIT7', { isRedemptionBlocked: true }],
    ['GET', `/v1/referral/admin/withdrawals/${ids.withdrawalId}/payout-account`],
    ['PATCH', `/v1/referral/admin/withdrawals/${ids.withdrawalId}`, { status: 'rejected' }],
  ];

  await age(ADMIN, 31);
  const before = await fingerprint(pg);
  for (const [method, path, body] of routes) {
    const { status, code } = await call(ADMIN, method, path, body);
    assert.deepEqual([status, code], [403, 'STAFF_SIGN_IN_AGAIN'], `${method} ${path}`);
    assert.deepEqual(await fingerprint(pg), before, `${method} ${path} changed something`);
  }

  // The session is still good for everything else.
  await identity.requireStaffRole(ADMIN, ['finance']);
  assert.equal((await call(ADMIN, 'GET', '/v1/admin/payouts/settings')).status, 200);

  await age(ADMIN, 29);
  for (const [method, path, body] of routes) {
    const { status, code, text } = await call(ADMIN, method, path, body);
    const label = `${method} ${path} -> ${status} ${text.slice(0, 200)}`;
    assert.ok(
      status !== 401 && code !== 'STAFF_SIGN_IN_AGAIN' && code !== 'ROUTE_NOT_FOUND',
      label,
    );
    assert.ok(code !== 'STAFF_ROLE_REQUIRED' && status < 500, label);
  }

  await assert.rejects(identity.requireRecentStaffRole('token-buyer', ['finance']), {
    code: 'STAFF_ROLE_REQUIRED',
  });
});
