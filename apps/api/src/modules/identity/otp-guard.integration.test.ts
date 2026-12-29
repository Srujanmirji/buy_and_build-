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

import {
  BadRequestError,
  TooManyRequestsError,
  UnauthorizedError,
  UpstreamServiceError,
} from '../../platform/http/app-error.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from './identity.repository.js';
import { createIdentityRouter } from './identity.routes.js';
import {
  IdentityService,
  OTP_MAX_REQUESTS,
  OTP_MAX_REQUESTS_PER_DAY,
  OTP_MAX_TEXTS,
  OTP_MAX_TEXTS_PER_DAY,
  OTP_LOCK_MINUTES,
  OTP_MAX_WRONG_CODES,
} from './identity.service.js';
import { verifyMsg91Otp } from './msg91.client.js';

/**
 * The sign-in code limits against real migrations: wrong codes lock a number,
 * the daily cap outlasts the hourly one, and foreign numbers are refused.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const PHONE = '+919800000071';
const CODE = '482913';
const OWNER_IP = '198.51.100.1';
const STRANGER_IP = '203.0.113.9';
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
    verify: async (phone: string, code: string) => {
      calls.verify += 1;
      if (code === CODE) return phone;
      throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.');
    },
  });
  const signIn = (code = '000000') =>
    service.verifyMsg91AndCreateSession({ phone: PHONE, code, rememberMe: false });
  const signInWithToken = () =>
    service.verifyMsg91AndCreateSession({ accessToken: 'proven', rememberMe: false });
  return { calls, pg, service, signIn, signInWithToken };
}

test('the fifth wrong code locks the number, and the sixth never reaches MSG91', async () => {
  const { calls, service, signIn } = await setup();
  await service.sendOtp(PHONE);

  for (let attempt = 1; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
    await assert.rejects(signIn(), UnauthorizedError);
  }
  await assert.rejects(signIn(), TooManyRequestsError);
  await assert.rejects(signIn(), (error: unknown) => {
    assert.ok(error instanceof TooManyRequestsError);
    // Whole seconds left on the lock, for the Retry-After header.
    const seconds = error.retryAfterSeconds;
    assert.ok(Number.isInteger(seconds) && seconds >= 1 && seconds <= OTP_LOCK_MINUTES * 60, String(seconds));
    return true;
  });

  assert.equal(calls.verify, OTP_MAX_WRONG_CODES);
});

test('MSG91’s wrong-code answers count towards the lock, and its faults do not', async () => {
  const { pg } = await setup();
  let answer = { status: 401, body: { type: 'error', code: '201', message: 'Invalid authkey' } };
  const msg91: typeof fetch = async () =>
    new Response(JSON.stringify(answer.body), { status: answer.status });
  const service = new IdentityService(
    new IdentityRepository(drizzle(pg) as never),
    async () => PHONE,
    { send: async () => {}, verify: (phone, code) => verifyMsg91Otp(phone, code, 'key', msg91) },
  );
  const signIn = () =>
    service.verifyMsg91AndCreateSession({ phone: PHONE, code: CODE, rememberMe: false });

  await service.sendOtp(PHONE);

  for (let attempt = 0; attempt <= OTP_MAX_WRONG_CODES; attempt += 1) {
    await assert.rejects(signIn(), UpstreamServiceError);
  }

  answer = { status: 200, body: { type: 'error', code: '', message: 'OTP not match' } };
  for (let attempt = 1; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
    await assert.rejects(signIn(), UnauthorizedError);
  }
  await assert.rejects(signIn(), TooManyRequestsError);
});

test('a correct code sent with a burst of wrong ones is refused once the number locks', async () => {
  // Every guess in the burst passes the first check, before any is counted.
  let isLocked = false;
  const service = new IdentityService(
    {
      findOtpLock: async () => (isLocked ? new Date(Date.now() + 60_000) : null),
      hasRecentText: async () => true,
    } as never,
    async () => PHONE,
    {
      send: async () => {},
      verify: async (phone: string) => {
        isLocked = true; // The rest of the burst was counted meanwhile.
        return phone;
      },
    },
  );

  await assert.rejects(
    service.verifyMsg91AndCreateSession({ phone: PHONE, code: CODE, rememberMe: false }),
    TooManyRequestsError,
  );
});

test('the lock for wrong codes ends, and the next one needs five fresh guesses', async () => {
  const { pg, service, signIn } = await setup();
  await service.sendOtp(PHONE);
  // Both locks: the visitor's, and the one on the whole number.
  const expire = async () => {
    await pg.query(`update identity.otp_attempts set locked_until = now() - interval '1 second'`);
    await pg.query(`update identity.otp_challenges set expires_at = now() - interval '1 second'`);
  };

  for (let round = 0; round < 2; round += 1) {
    for (let attempt = 1; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
      await assert.rejects(signIn(), UnauthorizedError, `round ${round}, guess ${attempt}`);
    }
    await assert.rejects(signIn(), TooManyRequestsError);
    await assert.rejects(signIn(CODE), TooManyRequestsError, 'not even the right code');
    await expire();
  }
  await signIn(CODE);
});

test('a stranger asking for codes cannot stop the owner asking, on the website or in the app', async () => {
  const { service } = await setup();

  for (let asked = 0; asked < 20; asked += 1) {
    await service.requestOtp(PHONE, STRANGER_IP);
    await service.sendOtp(PHONE, STRANGER_IP);
  }

  assert.equal((await service.requestOtp(PHONE, STRANGER_IP)).allowed, false);
  assert.equal((await service.requestOtp(PHONE, OWNER_IP)).allowed, true);
  assert.equal((await service.sendOtp(PHONE, OWNER_IP)).allowed, true);
});

test('over HTTP, the owner signs in after a stranger has used up their own requests', async () => {
  const { service } = await setup();
  const app = express().use(express.json()).use(createIdentityRouter(service));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const post = (path: string, ip: string, body: object) =>
      fetch(`http://127.0.0.1:${address.port}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-real-ip': ip },
        body: JSON.stringify(body),
      });
    const mayAsk = async (ip: string) =>
      ((await (await post('/otp/request', ip, { phone: PHONE })).json()) as { allowed: boolean }).allowed;

    // Addresses from one IPv6 block are one visitor.
    for (let asked = 0; asked < OTP_MAX_REQUESTS; asked += 1) await mayAsk(`2001:db8::${asked + 1}`);
    assert.equal(await mayAsk('2001:db8::99'), false);

    assert.equal(await mayAsk(OWNER_IP), true);
    const verified = await post('/msg91/verify', OWNER_IP, { accessToken: 'proven', rememberMe: false });
    assert.equal(verified.status, 200);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('texts to a number running out does not refuse the right code', async () => {
  const { calls, service, signIn } = await setup();

  for (let sent = 0; sent <= OTP_MAX_TEXTS; sent += 1) await service.sendOtp(PHONE, `10.0.0.${sent}`);
  assert.equal((await service.sendOtp(PHONE, OWNER_IP)).allowed, false);
  assert.equal(calls.send, OTP_MAX_TEXTS);

  const session = await signIn(CODE);
  assert.equal(session.response.user.phone, PHONE);
  // Proven, so the counts start clean.
  assert.equal((await service.sendOtp(PHONE, OWNER_IP)).allowed, true);
});

test('wrong codes are still counted, and still lock, while texts are refused', async () => {
  const { calls, service, signIn } = await setup();
  for (let sent = 0; sent <= OTP_MAX_TEXTS; sent += 1) await service.sendOtp(PHONE, `10.0.0.${sent}`);

  for (let attempt = 1; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
    await assert.rejects(signIn(), UnauthorizedError);
  }
  await assert.rejects(signIn(), TooManyRequestsError);
  await assert.rejects(signIn(CODE), TooManyRequestsError);
  assert.equal(calls.verify, OTP_MAX_WRONG_CODES);
});

test('signing in on the website does not hand a guesser a fresh set of guesses', async () => {
  const { calls, service, signIn, signInWithToken } = await setup();
  await service.sendOtp(PHONE);
  for (let attempt = 0; attempt < OTP_MAX_WRONG_CODES; attempt += 1) await assert.rejects(signIn());

  await signInWithToken();

  await assert.rejects(signIn(CODE), TooManyRequestsError);
  assert.equal(calls.verify, OTP_MAX_WRONG_CODES);
});

test('the daily cap on texts holds across addresses that wait out every hourly window', async () => {
  const { calls, pg, service } = await setup();

  for (let sent = 0; sent < OTP_MAX_TEXTS_PER_DAY; sent += 1) {
    // Each pass starts a fresh hour, so only the daily count can stop it.
    await pg.query(
      `update identity.otp_attempts
          set window_started_at = now() - interval '2 hours', request_count = 0
        where phone = $1`,
      [PHONE],
    );
    assert.equal((await service.sendOtp(PHONE, `10.0.0.${sent}`)).allowed, true, `send ${sent + 1}`);
  }
  const refused = await service.sendOtp(PHONE, OWNER_IP);

  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 60 * 60, 'locked past the hourly lock');
  assert.equal(calls.send, OTP_MAX_TEXTS_PER_DAY);
});

test('one address is held to its hourly and daily share of a number', async () => {
  const { pg, service } = await setup();
  const anHourPasses = () =>
    pg.query(`update identity.otp_challenges set created_at = created_at - interval '61 minutes'`);

  let sent = 0;
  while (sent < OTP_MAX_REQUESTS_PER_DAY) {
    for (let inHour = 0; inHour < OTP_MAX_REQUESTS; inHour += 1) {
      assert.equal((await service.requestOtp(PHONE, OWNER_IP)).allowed, true, `ask ${sent + 1}`);
      sent += 1;
    }
    const refused = await service.requestOtp(PHONE, OWNER_IP);
    assert.equal(refused.allowed, false);
    assert.ok(refused.retryAfterSeconds > 0);
    await anHourPasses();
  }

  const refused = await service.requestOtp(PHONE, OWNER_IP);
  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 60 * 60, 'the rest of the day, not another hour');
});

test('asking twice at once does not slip past the limit', async () => {
  const { calls, service } = await setup();

  const answers = await Promise.all(
    Array.from({ length: 10 }, () => service.sendOtp(PHONE, OWNER_IP)),
  );

  assert.equal(answers.filter((answer) => answer.allowed).length, OTP_MAX_REQUESTS);
  assert.equal(calls.send, OTP_MAX_REQUESTS);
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
