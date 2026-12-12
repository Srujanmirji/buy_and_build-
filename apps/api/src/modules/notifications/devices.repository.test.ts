import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { DevicesRepository, MAX_DEVICES_PER_USER } from './devices.repository.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * Push tokens, against the real migrations: which account a token belongs
 * to, and how many phones one account may hold.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

let setupDisable: (userId: string) => Promise<unknown>;

const token = (n: number | string) => `ExponentPushToken[device-${n}]`;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const users = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919845012345'), ('+919845054321') returning id`,
    )
  ).rows;
  const rows = async () =>
    (
      await pg.query<{ token: string; user_id: string; platform: string; last_seen_at: Date; created_at: Date }>(
        `select token, user_id, platform, last_seen_at, created_at from notifications.devices order by token`,
      )
    ).rows;
  /** A phone seen some minutes ago, put straight in the table. */
  const seen = (userId: string, n: number, minutesAgo: number) =>
    pg.query(
      `insert into notifications.devices (token, user_id, platform, last_seen_at, created_at)
       values ($1, $2, 'android', now() - make_interval(mins => $3::int), now() - make_interval(mins => $3::int))`,
      [token(n), userId, minutesAgo],
    );
  setupDisable = (userId: string) => pg.query(`update identity.users set disabled_at = now() where id = $1`, [userId]);
  return { devices: new DevicesRepository(db as never), me: users[0]!.id, other: users[1]!.id, rows, seen };
}

test('registering a token stores it against the account and platform', async () => {
  const { devices, me, rows } = await setup();

  await devices.register(me, token(1), 'ios');

  const [row] = await rows();
  assert.equal(row?.token, token(1));
  assert.equal(row?.user_id, me);
  assert.equal(row?.platform, 'ios');
});

test('a token registered from a second account moves to it', async () => {
  const { devices, me, other, rows } = await setup();
  await devices.register(me, token(1), 'android');

  await devices.register(other, token(1), 'ios');

  const all = await rows();
  assert.equal(all.length, 1);
  assert.equal(all[0]?.user_id, other);
  assert.equal(all[0]?.platform, 'ios');
});

test('registering again from the same account refreshes it without adding a row', async () => {
  const { devices, me, rows, seen } = await setup();
  await seen(me, 1, 60);
  const [before] = await rows();

  await devices.register(me, token(1), 'android');

  const all = await rows();
  assert.equal(all.length, 1);
  assert.ok(all[0]!.last_seen_at.getTime() > before!.last_seen_at.getTime(), 'last seen moves forward');
  assert.equal(all[0]!.created_at.getTime(), before!.created_at.getTime(), 'first registration time is kept');
});

test(`the ${MAX_DEVICES_PER_USER + 1}th phone drops the one seen longest ago`, async () => {
  const { devices, me, other, rows, seen } = await setup();
  // Ten phones, phone 3 seen longest ago; and one of someone else's, older still.
  for (let n = 1; n <= MAX_DEVICES_PER_USER; n += 1) await seen(me, n, n === 3 ? 500 : n);
  await seen(other, 99, 1000);

  await devices.register(me, token('new'), 'android');

  const all = await rows();
  const mine = all.filter((row) => row.user_id === me).map((row) => row.token);
  assert.equal(MAX_DEVICES_PER_USER, 10, 'the plan sets ten phones per account');
  assert.equal(mine.length, MAX_DEVICES_PER_USER);
  assert.ok(mine.includes(token('new')), 'the phone just registered stays');
  assert.ok(!mine.includes(token(3)), 'the phone seen longest ago goes');
  assert.ok(
    all.some((row) => row.token === token(99)),
    "another account's phones are not counted or touched",
  );
});

test('the phone just registered stays even when the others look more recent', async () => {
  const { devices, me, rows, seen } = await setup();
  // Clock skew: ten phones stamped in the future.
  for (let n = 1; n <= MAX_DEVICES_PER_USER; n += 1) await seen(me, n, -60 - n);

  await devices.register(me, token('new'), 'ios');

  const mine = (await rows()).map((row) => row.token);
  assert.equal(mine.length, MAX_DEVICES_PER_USER);
  assert.ok(mine.includes(token('new')));
});

test('removing takes only my own token', async () => {
  const { devices, me, other, rows } = await setup();
  await devices.register(me, token(1), 'android');
  await devices.register(other, token(2), 'android');

  await devices.remove(me, token(2));
  await devices.remove(me, token('unknown'));
  assert.deepEqual(
    (await rows()).map((row) => row.token),
    [token(1), token(2)],
  );

  await devices.remove(me, token(1));
  assert.deepEqual(
    (await rows()).map((row) => row.token),
    [token(2)],
  );
});

test('a deleted account registers nothing', async () => {
  const { devices, me, rows } = await setup();
  await setupDisable(me);

  await devices.register(me, token(1), 'android');

  assert.deepEqual(await rows(), []);
});

test('a failed query does not carry the token into the error that gets logged', async () => {
  const { devices, me } = await setup();
  // Postgres text cannot hold NUL, so this fails in the database.
  const secret = 'ExponentPushToken[secret\u0000]';

  for (const attempt of [() => devices.register(me, secret, 'ios'), () => devices.remove(me, secret)]) {
    const error = await attempt().then(
      () => assert.fail('expected the query to fail'),
      (failure: unknown) => failure,
    );
    assert.ok(error instanceof Error);
    const logged = JSON.stringify({ ...error, message: error.message, cause: String(error.cause) });
    assert.ok(!logged.includes('secret'), logged);
    assert.equal((error as Error & { code?: string }).code, '22021', 'the SQLSTATE stays, for the 503 check');
  }
});
