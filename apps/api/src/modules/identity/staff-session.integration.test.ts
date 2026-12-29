import assert from 'node:assert/strict';
import test from 'node:test';

import { startStaffApp } from '../../test-support/staff-app.js';
import { PHONES } from '../../test-support/whole-app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { PhoneChangeService } from './phone-change.service.js';

/** How long a session carries staff rights, against real migrations. */
const HOUR = 60;
const DAY = 24 * HOUR;
const ADMIN = 'token-admin';

const sessionEnded = (error: unknown) =>
  error instanceof UnauthorizedError &&
  error.code === 'SESSION_INVALID' &&
  error.message === 'Your staff session has ended. Sign in again.';

test('a staff session older than 12 hours', async (t) => {
  const { age, call, identity, ids, pg } = await startStaffApp(t);

  await t.test('is refused at each gate, revoked, and then not signed in', async () => {
    const gates = {
      requireStaffRole: () => identity.requireStaffRole(ADMIN, ['finance']),
      requireAnyStaff: () => identity.requireAnyStaff(ADMIN),
      requireAdmin: () => identity.requireAdmin(ADMIN),
      requireVerifier: () => identity.requireVerifier(ADMIN),
    };
    for (const [name, gate] of Object.entries(gates)) {
      await age(ADMIN, 12 * HOUR - 1);
      await gate();
      await age(ADMIN, 12 * HOUR + 1);
      await assert.rejects(gate(), sessionEnded, name);
      const me = await call(ADMIN, 'GET', '/v1/auth/me');
      assert.equal(me.status, 401, name);
    }
  });

  await t.test('stays signed in as an ordinary customer', async () => {
    await age(ADMIN, 13 * HOUR);
    const user = await identity.requireUser(ADMIN);
    assert.deepEqual(user.staffRoles, []);
    assert.equal(user.isStaffSessionOver, true);

    const me = await call(ADMIN, 'GET', '/v1/auth/me');
    assert.equal(me.status, 200);
    // The account's own roles are still reported.
    assert.deepEqual((JSON.parse(me.text) as { staffRoles: string[] }).staffRoles, ['head_admin']);
    assert.equal((await call(ADMIN, 'GET', '/v1/notifications')).status, 200);
    await identity.requireUser(ADMIN);
  });

  await t.test('opens no private media and no identity papers', async () => {
    await pg.query(`update estate.listings set status = 'pending_review' where id = $1`, [
      ids.listingId,
    ]);
    const photo = `/v1/listings/photos/${ids.photoId}`;
    const document = `/v1/listings/documents/${ids.documentId}`;
    const papers = `/v1/admin/seller-applications/documents/${ids.sellerDocumentId}/file`;

    await age(ADMIN, HOUR);
    for (const path of [photo, document, papers]) {
      assert.equal((await call(ADMIN, 'GET', path)).status, 200, path);
    }
    await age(ADMIN, 13 * HOUR);
    assert.equal((await call(ADMIN, 'GET', photo)).status, 404);
    assert.equal((await call(ADMIN, 'GET', document)).status, 404);
    assert.equal((await call(ADMIN, 'GET', papers)).status, 401);
  });

  await t.test(
    'is asked to sign in again by staff actions that customers and drivers share',
    async () => {
      const jobs = await pg.query<{ id: string }>('select id from trades.service_jobs limit 1');
      const job = `/v1/services/jobs/${jobs.rows[0]!.id}/actions`;
      await age(ADMIN, 13 * HOUR);
      for (const [method, path, body] of [
        ['GET', '/v1/delivery/orders', undefined],
        ['POST', job, { action: 'start' }],
      ] as const) {
        const { status, code } = await call(ADMIN, method, path, body);
        assert.deepEqual([status, code], [403, 'STAFF_SIGN_IN_AGAIN'], path);
      }
      assert.equal((await call('token-buyer', 'GET', '/v1/delivery/orders')).code, 'NOT_A_DRIVER');
    },
  );

  await t.test('does not let the account move its number', async () => {
    await age(ADMIN, 13 * HOUR);
    const change = new PhoneChangeService(identity, {} as never, {} as never, []);
    await assert.rejects(change.confirmCurrent(ADMIN, '123456', 'here'), {
      code: 'PHONE_CHANGE_NOT_ALLOWED',
    });
    await assert.rejects(change.requestCode(ADMIN, `+91${PHONES.openDelivery}`, 'here'), {
      code: 'PHONE_CHANGE_NOT_ALLOWED',
    });
  });

  await t.test('leaves an account with no staff roles as it was', async () => {
    await age('token-buyer', 29 * DAY);
    const buyer = await identity.requireUser('token-buyer');
    assert.equal(buyer.isStaffSessionOver, false);
    await assert.rejects(identity.requireAnyStaff('token-buyer'), { code: 'STAFF_ROLE_REQUIRED' });
    await assert.rejects(identity.requireAdmin('token-buyer'), { code: 'ADMIN_REQUIRED' });
    assert.equal((await call('token-buyer', 'GET', '/v1/auth/me')).status, 200);
  });
});
