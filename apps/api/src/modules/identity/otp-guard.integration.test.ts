import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import {
  BadRequestError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../platform/http/app-error.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from './identity.repository.js';
import {
  IdentityService,
  OTP_MAX_REQUESTS,
  OTP_MAX_REQUESTS_PER_DAY,
  OTP_MAX_WRONG_CODES,
} from './identity.service.js';

/**
 * The sign-in code limits against real migrations: wrong codes lock a number,
 * the daily cap outlasts the hourly one, and foreign numbers are refused.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const PHONE = '+919800000071';
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const calls = { send: 0, verify: 0 };
  const service = new IdentityService(new IdentityRepository(db as never), async () => PHONE, {
    send: async () => {
      calls.send += 1;
    },
    verify: async () => {
      calls.verify += 1;
      throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.');
    },
  });
  const signIn = () =>
    service.verifyMsg91AndCreateSession({ phone: PHONE, code: '000000', rememberMe: false });
  return { calls, pg, service, signIn };
}

test('the fifth wrong code locks the number, and the sixth never reaches MSG91', async () => {
  const { calls, signIn } = await setup();

  for (let attempt = 1; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
    await assert.rejects(signIn(), UnauthorizedError);
  }
  await assert.rejects(signIn(), TooManyRequestsError);
  await assert.rejects(signIn(), TooManyRequestsError);

  assert.equal(calls.verify, OTP_MAX_WRONG_CODES);
});

test('the daily cap locks a number that waits out every hourly window', async () => {
  const { calls, pg, service } = await setup();

  for (let sent = 0; sent < OTP_MAX_REQUESTS_PER_DAY; sent += 1) {
    // Each pass starts a fresh hour, so only the daily count can stop it.
    await pg.query(
      `update identity.otp_attempts
          set window_started_at = now() - interval '2 hours', request_count = 0
        where phone = $1`,
      [PHONE],
    );
    assert.equal((await service.sendOtp(PHONE)).allowed, true, `send ${sent + 1}`);
  }
  const refused = await service.sendOtp(PHONE);

  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 60 * 60, 'locked past the hourly lock');
  assert.equal(calls.send, OTP_MAX_REQUESTS_PER_DAY);
});

test('the hourly limit still applies inside the day', async () => {
  const { service } = await setup();

  for (let sent = 0; sent < OTP_MAX_REQUESTS; sent += 1) {
    assert.equal((await service.sendOtp(PHONE)).allowed, true);
  }

  assert.equal((await service.sendOtp(PHONE)).allowed, false);
});

test('a number outside India is refused before anything is sent or checked', async () => {
  const { calls, service } = await setup();

  await assert.rejects(service.sendOtp('+447700900123'), BadRequestError);
  await assert.rejects(
    service.verifyMsg91AndCreateSession({
      phone: '+447700900123',
      code: '123456',
      rememberMe: false,
    }),
    BadRequestError,
  );

  assert.deepEqual(calls, { send: 0, verify: 0 });
});
