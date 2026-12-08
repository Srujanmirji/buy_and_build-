import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from './identity.repository.js';

/**
 * Expired sign-in data holds IP addresses and phone numbers that are of no use
 * once it has expired, so the daily purge removes it and keeps what is live.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

test('the purge removes expired sign-in data and keeps what is still in use', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000081') returning id`,
  );
  const userId = rows[0]!.id;

  await pg.exec(`
    insert into identity.sessions (user_id, token_hash, ip_address, expires_at, revoked_at) values
      ('${userId}', '\\x01', '10.0.0.1', now() - interval '2 days', null),   -- expired
      ('${userId}', '\\x02', '10.0.0.2', now() + interval '20 days', now() - interval '2 days'), -- revoked
      ('${userId}', '\\x03', '10.0.0.3', now() - interval '1 hour', null),   -- expired, within grace
      ('${userId}', '\\x04', '10.0.0.4', now() + interval '20 days', null);  -- live
    insert into identity.otp_challenges (phone, code_hash, expires_at) values
      ('+919800000081', '\\x0a', now() - interval '2 days'),
      ('+919800000081', '\\x0b', now() + interval '5 minutes');
    insert into identity.otp_attempts (phone, last_requested_at, locked_until) values
      ('+919800000082', now() - interval '40 days', null),
      ('+919800000083', now() - interval '40 days', now() + interval '1 hour'),
      ('+919800000084', now() - interval '2 days', null);
  `);

  const purged = await new IdentityRepository(db as never).purgeExpiredSignIns();

  assert.deepEqual(purged, { sessions: 2, codes: 1, counters: 1 });
  const left = await pg.query<{ token_hash: Uint8Array }>(
    `select token_hash from identity.sessions order by token_hash`,
  );
  assert.deepEqual(
    left.rows.map((row) => Buffer.from(row.token_hash).toString('hex')),
    ['03', '04'],
  );
  const counters = await pg.query<{ phone: string }>(
    `select phone from identity.otp_attempts order by phone`,
  );
  assert.deepEqual(
    counters.rows.map((row) => row.phone),
    ['+919800000083', '+919800000084'],
  );
});
