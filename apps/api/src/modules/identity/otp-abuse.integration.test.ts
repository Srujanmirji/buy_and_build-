import assert from 'node:assert/strict';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { TooManyRequestsError, UnauthorizedError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { IdentityRepository } from './identity.repository.js';
import { createIdentityRouter } from './identity.routes.js';
import {
  IdentityService,
  OTP_ADDRESS_TEXTS_PER_DAY,
  OTP_ADDRESS_TEXTS_PER_HOUR,
  OTP_MAX_WRONG_CODES,
  OTP_MAX_WRONG_CODES_PER_NUMBER,
  OTP_TOTAL_TEXTS_PER_DAY,
  OTP_TOTAL_TEXTS_PER_HOUR,
  otpTextCapFromEnv,
} from './identity.service.js';

/**
 * What a stranger can do with the app's sign-in texts: spend the company's money
 * on them, and keep an owner out by guessing at their code.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const PHONE = '+919800000071';
const CODE = '482913';
const OWNER_IP = '198.51.100.1';
const STRANGER_IP = '203.0.113.9';
const track = closeAfterEach();

const number = (n: number) => `+9198000001${String(n).padStart(2, '0')}`;

async function setup(cap: { perHour?: number; perDay?: number } = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const calls = { send: 0, verify: 0 };
  const errors: unknown[] = [];
  const service = new IdentityService(
    new IdentityRepository(db as never),
    async () => PHONE,
    {
      send: async () => {
        calls.send += 1;
      },
      verify: async (phone: string, code: string) => {
        calls.verify += 1;
        if (code === CODE) return phone;
        throw new UnauthorizedError(
          'OTP_VERIFICATION_INVALID',
          'That code is wrong or has expired.',
        );
      },
    },
    { phone: '+919800000099', code: '804713' },
    [],
    { ...cap, logger: { error: (context: unknown) => void errors.push(context) } as never },
  );
  const signIn = (visitor: string, code = '000000', phone = PHONE) =>
    service.verifyMsg91AndCreateSession({ phone, code, visitor, rememberMe: false });
  const later = (minutes: number) =>
    pg.query(
      `update identity.otp_challenges
          set created_at = created_at - interval '${minutes} minutes',
              expires_at = expires_at - interval '${minutes} minutes'`,
    );
  return { calls, errors, later, pg, service, signIn };
}

test('texts to any numbers stop at the hourly total, then at the daily one', async () => {
  const { calls, later, service } = await setup({ perHour: 4, perDay: 6 });
  const send = (n: number) => service.sendOtp(number(n), `10.0.0.${n}`);

  for (let n = 1; n <= 4; n += 1) assert.equal((await send(n)).allowed, true);
  const refused = await send(5);
  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 0 && refused.retryAfterSeconds <= 60 * 60);
  assert.equal(calls.send, 4);

  await later(61);
  assert.equal((await send(5)).allowed, true, 'the refusal spent nothing of this number');
  assert.equal((await send(6)).allowed, true);
  const spent = await send(7);
  assert.equal(spent.allowed, false);
  assert.ok(spent.retryAfterSeconds > 60 * 60, 'the rest of the day');
  assert.equal(calls.send, 6);
});

test('a burst to different numbers does not slip past the total', async () => {
  const { calls, service } = await setup({ perHour: 3, perDay: 10 });

  await Promise.all(Array.from({ length: 8 }, (_, n) => service.sendOtp(number(n), `10.0.0.${n}`)));

  assert.equal(calls.send, 3);
});

test('one address texting many numbers stops at its own limit, and nobody else is refused', async () => {
  const { calls, later, pg, service, signIn } = await setup();
  const stranger = (n: number) => service.sendOtp(number(n), STRANGER_IP);

  // Sent together, as a script would.
  const burst = await Promise.all(
    Array.from({ length: OTP_ADDRESS_TEXTS_PER_HOUR + 5 }, (_, n) => stranger(n)),
  );
  assert.equal(burst.filter((answer) => answer.allowed).length, OTP_ADDRESS_TEXTS_PER_HOUR);
  assert.equal(calls.send, OTP_ADDRESS_TEXTS_PER_HOUR);
  const refused = await stranger(90);
  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 0 && refused.retryAfterSeconds <= 60 * 60);

  // Another address still gets its code, for one of the same numbers too.
  assert.equal((await service.sendOtp(PHONE, OWNER_IP)).allowed, true);
  assert.equal((await service.sendOtp(number(0), OWNER_IP)).allowed, true);

  // Signing in, or a deleted account, gives the address nothing back.
  await service.sendOtp(PHONE, OWNER_IP);
  await signIn(OWNER_IP, CODE);
  await new IdentityRepository(drizzle(pg) as never).clearOtpAttempts(number(0));
  assert.equal((await stranger(91)).allowed, false);

  await later(61);
  assert.equal((await stranger(92)).allowed, true);
});

test('one address is held to a day of texts as well as an hour', async () => {
  const { calls, later, service } = await setup();
  let sent = 0;
  while (sent < OTP_ADDRESS_TEXTS_PER_DAY) {
    if (sent > 0 && sent % OTP_ADDRESS_TEXTS_PER_HOUR === 0) await later(61);
    assert.equal((await service.sendOtp(number(sent), STRANGER_IP)).allowed, true, `text ${sent}`);
    sent += 1;
  }
  await later(61);

  const refused = await service.sendOtp(PHONE, STRANGER_IP);
  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 60 * 60, 'the rest of the day');
  assert.equal(calls.send, OTP_ADDRESS_TEXTS_PER_DAY);
});

test('asking for a code while wrong codes have you locked sends no text', async () => {
  const { calls, service, signIn } = await setup();
  await service.sendOtp(PHONE, STRANGER_IP);
  for (let guess = 0; guess < OTP_MAX_WRONG_CODES; guess += 1) {
    await assert.rejects(signIn(STRANGER_IP));
  }

  const refused = await service.sendOtp(PHONE, STRANGER_IP);
  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds > 0 && refused.retryAfterSeconds <= 60 * 60);
  assert.equal(calls.send, 1);

  assert.equal((await service.sendOtp(PHONE, OWNER_IP)).allowed, true);
  // The website signs in with a token, which this lock does not refuse.
  assert.equal((await service.requestOtp(PHONE, STRANGER_IP)).allowed, true);
});

test('reaching half of a total is logged as an error, once', async () => {
  const { errors, service } = await setup({ perHour: 6, perDay: 100 });

  for (let n = 1; n <= 2; n += 1) await service.sendOtp(number(n));
  assert.equal(errors.length, 0);
  for (let n = 3; n <= 5; n += 1) await service.sendOtp(number(n));
  assert.equal(errors.length, 1);
});

test('signing in does not give the total its text back, and keeps no number for it', async () => {
  const { pg, service, signIn } = await setup({ perHour: 2, perDay: 10 });
  await service.sendOtp(PHONE, OWNER_IP);
  await signIn(OWNER_IP, CODE);
  await service.sendOtp(number(1), OWNER_IP);

  assert.equal((await service.sendOtp(number(2), OWNER_IP)).allowed, false);
  const kept = await pg.query(`select 1 from identity.otp_challenges where phone = $1`, [PHONE]);
  assert.equal(kept.rows.length, 0);
});

test('the reviewer number texts nothing, so it is outside the total', async () => {
  const { service } = await setup({ perHour: 1, perDay: 1 });

  assert.equal((await service.sendOtp('+919800000099', OWNER_IP)).allowed, true);
  assert.equal((await service.sendOtp(PHONE, OWNER_IP)).allowed, true);
  assert.equal((await service.sendOtp('+919800000099', STRANGER_IP)).allowed, true);
});

test('the totals have values in code, which the environment may change', () => {
  assert.deepEqual(otpTextCapFromEnv({}), {
    perHour: OTP_TOTAL_TEXTS_PER_HOUR,
    perDay: OTP_TOTAL_TEXTS_PER_DAY,
  });
  assert.deepEqual(otpTextCapFromEnv({ OTP_TEXTS_PER_HOUR: ' 50 ', OTP_TEXTS_PER_DAY: '400' }), {
    perHour: 50,
    perDay: 400,
  });
  for (const bad of ['0', '-1', '1.5', 'many']) {
    assert.throws(() => otpTextCapFromEnv({ OTP_TEXTS_PER_HOUR: bad }), /OTP_TEXTS_PER_HOUR/);
  }
});

test('a stranger’s wrong codes lock the stranger out, not the owner', async () => {
  const { service, signIn } = await setup();
  await service.sendOtp(PHONE, OWNER_IP);

  for (let attempt = 1; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
    await assert.rejects(signIn(STRANGER_IP), UnauthorizedError);
  }
  await assert.rejects(signIn(STRANGER_IP), TooManyRequestsError);
  await assert.rejects(signIn(STRANGER_IP, CODE), TooManyRequestsError);

  assert.equal((await signIn(OWNER_IP, CODE)).response.user.phone, PHONE);
});

test('many addresses together still cannot guess past the limit for the number', async () => {
  const { calls, service, signIn } = await setup();
  await service.sendOtp(PHONE, OWNER_IP);

  for (let guess = 0; guess < OTP_MAX_WRONG_CODES_PER_NUMBER; guess += 1) {
    await assert.rejects(signIn(`10.0.1.${guess}`));
  }

  await assert.rejects(signIn(OWNER_IP, CODE), TooManyRequestsError);
  assert.equal(calls.verify, OTP_MAX_WRONG_CODES_PER_NUMBER);
});

test('with no text sent lately there is no code to guess: nothing is asked or counted', async () => {
  const { calls, later, service, signIn } = await setup();
  const guessing = async () => {
    for (let attempt = 0; attempt <= OTP_MAX_WRONG_CODES_PER_NUMBER; attempt += 1) {
      await assert.rejects(signIn(STRANGER_IP), UnauthorizedError);
    }
  };

  await guessing();
  // Asking the website's gate sends no text from here.
  await service.requestOtp(PHONE, STRANGER_IP);
  await guessing();
  assert.equal(calls.verify, 0);

  await service.sendOtp(PHONE, OWNER_IP);
  await later(11);
  await guessing();
  assert.equal(calls.verify, 0);

  await service.sendOtp(PHONE, OWNER_IP);
  await later(9);
  assert.equal((await signIn(STRANGER_IP, CODE)).response.user.phone, PHONE);
});

test('over HTTP, the wrong codes are counted against the address they came from', async () => {
  const { service } = await setup();
  await service.sendOtp(PHONE, OWNER_IP);
  const app = express()
    .use(express.json())
    .use(createIdentityRouter(service))
    .use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const verify = async (ip: string, code: string) =>
      (
        await fetch(`http://127.0.0.1:${address.port}/msg91/verify`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-real-ip': ip },
          body: JSON.stringify({ phone: PHONE, code, rememberMe: false, client: 'native' }),
        })
      ).status;

    for (let attempt = 0; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
      await verify(STRANGER_IP, '000000');
    }
    assert.equal(await verify(STRANGER_IP, CODE), 429);
    assert.equal(await verify(OWNER_IP, CODE), 200);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('one address that keeps coming back every hour never locks the number', async () => {
  const { later, service, signIn } = await setup();

  for (let round = 0; round < 5; round += 1) {
    await service.sendOtp(PHONE, STRANGER_IP);
    for (let attempt = 0; attempt < OTP_MAX_WRONG_CODES; attempt += 1) {
      await assert.rejects(signIn(STRANGER_IP));
    }
    await later(61);
  }

  await service.sendOtp(PHONE, OWNER_IP);
  assert.equal((await signIn(OWNER_IP, CODE)).response.user.phone, PHONE);
});

test('asking to delete your account checks a code only for your own number', async () => {
  const { calls, service, signIn } = await setup();
  await service.sendOtp(PHONE, OWNER_IP);
  const deletion = new AccountDeletionService(
    {
      requireUser: async () => ({ id: 'user-1', phone: number(1) }) as never,
      verifyFreshOtp: service.verifyFreshOtp.bind(service),
    },
    { findSellerId: async () => null, eraseAccount: async () => assert.fail('erased') },
    {
      countOpenOrders: async () => 0,
      unpaidSellerBalancePaise: async () => 0,
      unpaidAgentRupees: async () => 0,
      erasers: [],
      removeFile: async () => {},
      onFileRemovalFailed: () => {},
    },
  );

  for (let guess = 0; guess <= OTP_MAX_WRONG_CODES_PER_NUMBER; guess += 1) {
    await assert.rejects(deletion.deleteAccount('token', { phone: PHONE, code: '000000' }), {
      code: 'OTP_WRONG_NUMBER',
    });
  }
  assert.equal(calls.verify, 0);
  assert.equal((await signIn(OWNER_IP, CODE)).response.user.phone, PHONE);
});

test('a fresh code is only ever for the account’s own number, and wrong ones count against the asker', async () => {
  const { calls, service } = await setup();
  await service.sendOtp(PHONE, OWNER_IP);
  const check = (ownPhone: string, code: string, visitor: string) =>
    service.verifyFreshOtp({ phone: PHONE, code }, { ownPhone, visitor });

  await assert.rejects(check(number(1), CODE, STRANGER_IP), { code: 'OTP_WRONG_NUMBER' });
  assert.equal(calls.verify, 0);
  // A widget token proves PHONE here, whatever account asks.
  await assert.rejects(
    service.verifyFreshOtp({ accessToken: 'proven' }, { ownPhone: number(1), visitor: OWNER_IP }),
    { code: 'OTP_WRONG_NUMBER' },
  );

  for (let guess = 0; guess < OTP_MAX_WRONG_CODES; guess += 1) {
    await assert.rejects(check(PHONE, '000000', STRANGER_IP));
  }
  await assert.rejects(check(PHONE, CODE, STRANGER_IP), { code: 'OTP_LOCKED' });
  assert.equal(await check(PHONE, CODE, OWNER_IP), PHONE);
});
