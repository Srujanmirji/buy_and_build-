import assert from 'node:assert/strict';
import test from 'node:test';

import { startStaffApp } from '../../test-support/staff-app.js';
import { hashSessionToken } from './identity.service.js';

/** Signing an account out everywhere except where it asks from. */
test('logout-others ends the other sessions and their phones’ push alerts', async (t) => {
  const { call, pg } = await startStaffApp(t);
  const person = async (name: string) =>
    (
      await pg.query<{ id: string }>(`select id from identity.users where full_name = $1`, [
        `Person ${name}`,
      ])
    ).rows[0]!.id;
  const session = async (userId: string, token: string) => {
    await pg.query(
      `insert into identity.sessions (user_id, token_hash, expires_at) values ($1, $2, '2099-01-01')`,
      [userId, hashSessionToken(token)],
    );
  };
  const device = async (userId: string, name: string) => {
    await pg.query(
      `insert into notifications.devices (token, user_id, platform) values ($1, $2, 'android')`,
      [`ExponentPushToken[${name}]`, userId],
    );
  };
  const signedIn = async (token: string) => (await call(token, 'GET', '/v1/auth/me')).status;
  const phones = async (userId: string) =>
    (await pg.query(`select 1 from notifications.devices where user_id = $1`, [userId])).rows
      .length;

  // A customer and a member of staff: it is the same for both.
  for (const who of ['buyer', 'admin']) {
    await t.test(who, async () => {
      const userId = await person(who);
      const otherId = await person('owner');
      await session(userId, `${who}-laptop`);
      await session(userId, `${who}-phone`);
      await pg.query(`delete from notifications.devices`);
      await device(userId, `${who}-one`);
      await device(userId, `${who}-two`);
      await device(otherId, `${who}-neighbour`);

      assert.equal((await call(`token-${who}`, 'POST', '/v1/auth/logout-others')).status, 204);

      assert.equal(await signedIn(`token-${who}`), 200);
      assert.equal(await signedIn(`${who}-laptop`), 401);
      assert.equal(await signedIn(`${who}-phone`), 401);
      assert.equal(await phones(userId), 0);
      assert.equal(await signedIn('token-owner'), 200);
      assert.equal(await phones(otherId), 1);
    });
  }

  await t.test('works for a blocked account', async () => {
    await pg.query(
      `update identity.users set blocked_at = now(), blocked_reason = 'Spam' where full_name = 'Person buyer'`,
    );
    assert.equal((await call('token-buyer', 'POST', '/v1/auth/logout-others')).status, 204);
  });

  await t.test('asks who is calling', async () => {
    assert.equal((await call('no-such-session', 'POST', '/v1/auth/logout-others')).status, 401);
  });
});
