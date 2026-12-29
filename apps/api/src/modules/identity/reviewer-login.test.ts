import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { IdentityRepository } from './identity.repository.js';
import { IdentityService } from './identity.service.js';
import { reviewerLoginFromEnv } from './reviewer-login.js';

/**
 * The App Store and Play reviewers' sign-in: one number with a fixed code.
 */
const PHONE = '+919876500042';
const CODE = '804713';
const OTHER = '+919845012345';
const FORMATS = ['9876500042', '919876500042', '+919876500042', '+91 98765 00042'];
const reviewer = { phone: PHONE, code: CODE };

type Role = 'buyer' | 'agent' | 'admin' | 'driver' | 'verifier';

function build(
  options: {
    role?: Role | null;
    lockedUntil?: Date | null;
    lockAfterWrong?: Date | null;
    withSender?: boolean;
    withReviewer?: boolean;
  } = {},
) {
  const calls = {
    requests: [] as string[],
    wrong: [] as unknown[][],
    roles: [] as string[],
    users: [] as string[],
    sessions: 0,
    sent: [] as string[],
    checked: [] as string[],
  };

  const repository = {
    async recordOtpRequest(phone: string) {
      calls.requests.push(phone);
      return { lockedUntil: options.lockedUntil ?? null, requestCount: 1 };
    },
    async findOtpLock() {
      return options.lockedUntil ?? null;
    },
    async recordWrongCode(...args: unknown[]) {
      calls.wrong.push(args);
      return options.lockAfterWrong ?? null;
    },
    async findRolesByPhone(phone: string) {
      calls.roles.push(phone);
      return options.role ? { role: options.role, staffRoles: [] } : null;
    },
    async clearOtpAttempts() {},
    async hasRecentText() {
      return true;
    },
    async findOrCreateVerifiedUser(phone: string) {
      calls.users.push(phone);
      return { id: 'user-1', phone, role: 'buyer', disabledAt: null, isOnboarded: true };
    },
    async createSession() {
      calls.sessions += 1;
    },
  };

  // MSG91, standing in: it accepts only the code it "texted".
  const sender = {
    async send(phone: string) {
      calls.sent.push(phone);
    },
    async verify(phone: string, code: string) {
      calls.checked.push(phone);
      if (code !== '555777') throw new Error('MSG91 says no');
      return phone;
    },
  };

  const service = new IdentityService(
    repository as never,
    async () => {
      throw new Error('the access token path must not be used here');
    },
    options.withSender ? sender : undefined,
    options.withReviewer === false ? undefined : reviewer,
  );
  const signIn = (phone: string, code: string) =>
    service.verifyMsg91AndCreateSession({ phone, code, rememberMe: true });

  return { calls, service, signIn };
}

const env = (phone?: string, code?: string) => ({
  REVIEW_LOGIN_PHONE: phone,
  REVIEW_LOGIN_CODE: code,
});

test('off when neither variable is set, or both are blank', () => {
  assert.equal(reviewerLoginFromEnv({}), null);
  assert.equal(reviewerLoginFromEnv(env('', '')), null);
  assert.equal(reviewerLoginFromEnv(env('  ', ' ')), null);
});

test('half set up stops the boot', () => {
  assert.throws(() => reviewerLoginFromEnv(env(PHONE)), /must be set together/);
  assert.throws(() => reviewerLoginFromEnv(env(PHONE, '')), /must be set together/);
  assert.throws(() => reviewerLoginFromEnv(env(undefined, CODE)), /must be set together/);
  assert.throws(() => reviewerLoginFromEnv(env(' ', CODE)), /must be set together/);
});

test('a number that is not an Indian mobile stops the boot', () => {
  for (const phone of ['+447700900123', '12345', '5876500042', '09876500042', 'reviewer']) {
    assert.throws(() => reviewerLoginFromEnv(env(phone, CODE)), /REVIEW_LOGIN_PHONE/, phone);
  }
});

test('a weak or wrong-length code stops the boot, without repeating it', () => {
  const weak = [
    ...'0123456789'.split('').map((digit) => digit.repeat(6)),
    '012345',
    '123456',
    '234567',
    '456789',
    '987654',
    '654321',
    '543210',
    '80471',
    '8047139',
    '80471a',
    '８０４７１３',
  ];
  for (const code of weak) {
    assert.throws(
      () => reviewerLoginFromEnv(env(PHONE, code)),
      (error: Error) => /REVIEW_LOGIN_CODE/.test(error.message) && !error.message.includes(code),
      code,
    );
  }
});

test('the configured number is folded to one form, however it was typed', () => {
  for (const phone of [...FORMATS, ` ${PHONE} `]) {
    assert.deepEqual(reviewerLoginFromEnv(env(phone, CODE)), reviewer, phone);
  }
});

test('asking for a code is allowed and counted, and nothing is sent', async () => {
  for (const withSender of [false, true]) {
    for (const format of FORMATS) {
      const { calls, service } = build({ withSender });

      assert.equal((await service.sendOtp(format)).allowed, true);
      assert.deepEqual(calls.requests, [PHONE]);
      assert.deepEqual(calls.sent, []);
    }
  }
});

test('a locked reviewer number is told so, like any other', async () => {
  const { calls, service } = build({ lockedUntil: new Date(Date.now() + 30 * 60_000) });

  assert.equal((await service.sendOtp(PHONE)).allowed, false);
  assert.deepEqual(calls.requests, [PHONE]);
});

test('the fixed code signs in as that number, however the client formats it', async () => {
  for (const format of FORMATS) {
    const { calls, signIn } = build();

    const session = await signIn(format, CODE);

    assert.equal(session.response.user.phone, PHONE);
    assert.equal(calls.sessions, 1);
  }
});

test('the account staying an ordinary one after it posts and returns still signs in', async () => {
  const { calls, signIn } = build({ role: 'buyer' });

  await signIn(PHONE, CODE);

  assert.equal(calls.sessions, 1);
});

test('a wrong code is refused and counted toward the lock', async () => {
  for (const code of ['804714', '80471', '8047130', '555777']) {
    const { calls, signIn } = build({ withSender: true });

    await assert.rejects(signIn(PHONE, code), {
      code: 'OTP_VERIFICATION_INVALID',
      statusCode: 401,
    });
    assert.deepEqual(
      calls.wrong,
      [[PHONE, 'unknown', { perVisitor: 5, perNumber: 20, lockMinutes: 60 }]],
      code,
    );
    assert.deepEqual(calls.checked, [], 'MSG91 is never asked about the reviewer number');
    assert.equal(calls.sessions, 0);
  }
});

test('the wrong code that trips the lock answers as locked', async () => {
  const { signIn } = build({ lockAfterWrong: new Date(Date.now() + 60 * 60_000) });

  await assert.rejects(signIn(PHONE, '804714'), { code: 'OTP_LOCKED' });
});

test('a locked number is refused even with the right code', async () => {
  const { calls, signIn } = build({ lockedUntil: new Date(Date.now() + 45 * 60_000) });

  await assert.rejects(signIn(PHONE, CODE), { code: 'OTP_LOCKED' });
  assert.equal(calls.sessions, 0);
});

test('the fixed code does nothing on any other number', async () => {
  const unconfigured = build();
  await assert.rejects(unconfigured.service.sendOtp(OTHER), { code: 'OTP_SENDER_UNCONFIGURED' });
  await assert.rejects(unconfigured.signIn(OTHER, CODE), { code: 'OTP_SENDER_UNCONFIGURED' });
  assert.deepEqual(unconfigured.calls.requests, []);
  assert.equal(unconfigured.calls.sessions, 0);

  const live = build({ withSender: true });
  await assert.rejects(live.signIn(OTHER, CODE), /MSG91 says no/);
  assert.deepEqual(live.calls.checked, [OTHER]);
  assert.equal(live.calls.sessions, 0);
});

test('other numbers are texted and checked by MSG91 as before', async () => {
  const { calls, service, signIn } = build({ withSender: true });

  assert.equal((await service.sendOtp(OTHER)).allowed, true);
  await signIn(OTHER, '555777');

  assert.deepEqual(calls.sent, [OTHER]);
  assert.deepEqual(calls.checked, [OTHER]);
  assert.deepEqual(calls.roles, [], 'no extra lookup for anybody else');
});

test('with the feature off, the number is like any other and nothing is looked up', async () => {
  const off = build({ withReviewer: false });
  await assert.rejects(off.service.sendOtp(PHONE), { code: 'OTP_SENDER_UNCONFIGURED' });
  await assert.rejects(off.signIn(PHONE, CODE), { code: 'OTP_SENDER_UNCONFIGURED' });
  assert.deepEqual(off.calls.requests, []);
  assert.deepEqual(off.calls.roles, []);
});

for (const role of ['admin', 'verifier', 'driver', 'agent'] as const) {
  test(`never for an account whose role is ${role}`, async () => {
    const unconfigured = build({ role });
    await assert.rejects(unconfigured.service.sendOtp(PHONE), { code: 'OTP_SENDER_UNCONFIGURED' });
    await assert.rejects(unconfigured.signIn(PHONE, CODE), { code: 'OTP_SENDER_UNCONFIGURED' });
    await assert.rejects(
      unconfigured.service.verifyFreshOtp(
        { phone: PHONE, code: CODE },
        { ownPhone: PHONE, allowReviewerCode: true },
      ),
      { code: 'OTP_SENDER_UNCONFIGURED' },
    );
    assert.deepEqual(unconfigured.calls.users, [], 'refused before the account is touched');
    assert.equal(unconfigured.calls.sessions, 0);

    // With SMS on, their number works the ordinary way and only that way.
    const live = build({ role, withSender: true });
    await live.service.sendOtp(PHONE);
    assert.deepEqual(live.calls.sent, [PHONE]);
    await assert.rejects(live.signIn(PHONE, CODE), /MSG91 says no/);
    assert.equal(live.calls.sessions, 0);
  });
}

test('a fresh-code check accepts the fixed code only where it is asked for', async () => {
  const { service } = build();

  assert.equal(
    await service.verifyFreshOtp(
      { phone: '9876500042', code: CODE },
      { ownPhone: PHONE, allowReviewerCode: true },
    ),
    PHONE,
  );
  // Everything else that asks for a fresh code, such as changing a payout bank account.
  await assert.rejects(service.verifyFreshOtp({ phone: PHONE, code: CODE }, { ownPhone: PHONE }), {
    code: 'OTP_SENDER_UNCONFIGURED',
  });

  const live = build({ withSender: true });
  await assert.rejects(
    live.service.verifyFreshOtp({ phone: PHONE, code: CODE }, { ownPhone: PHONE }),
    /MSG91 says no/,
  );
  assert.deepEqual(live.calls.checked, [PHONE]);
});

function deletionFor(accountPhone: string) {
  const erased: string[] = [];
  const { service } = build();
  const deletion = new AccountDeletionService(
    {
      requireUser: async () => ({ id: 'user-1', phone: accountPhone }) as never,
      verifyFreshOtp: service.verifyFreshOtp.bind(service),
    },
    {
      findSellerId: async () => null,
      eraseAccount: async (userId) => {
        erased.push(userId);
        return { storageKeys: [] };
      },
    },
    {
      countOpenOrders: async () => 0,
      unpaidSellerBalancePaise: async () => 0,
      unpaidAgentRupees: async () => 0,
      erasers: [],
      removeFile: async () => {},
      onFileRemovalFailed: () => {},
    },
  );
  return { deletion, erased };
}

test('the fixed code deletes the reviewer account', async () => {
  const { deletion, erased } = deletionFor(PHONE);

  await deletion.deleteAccount('token', { phone: PHONE, code: CODE });

  assert.deepEqual(erased, ['user-1']);
});

test('the fixed code deletes nobody else', async () => {
  const { deletion, erased } = deletionFor(OTHER);

  await assert.rejects(deletion.deleteAccount('token', { phone: PHONE, code: CODE }), {
    code: 'OTP_WRONG_NUMBER',
  });
  await assert.rejects(deletion.deleteAccount('token', { phone: OTHER, code: CODE }), {
    code: 'OTP_SENDER_UNCONFIGURED',
  });

  assert.deepEqual(erased, []);
});

const track = closeAfterEach();

test('against the real schema: a new number, then a buyer, then staff', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations'),
  });
  const service = new IdentityService(
    new IdentityRepository(db as never),
    async () => PHONE,
    undefined,
    reviewer,
  );
  const signIn = (code: string) =>
    service.verifyMsg91AndCreateSession({ phone: PHONE, code, rememberMe: false });

  // No account yet, then the buyer account that the first sign-in made.
  assert.equal((await signIn(CODE)).response.user.role, 'buyer');
  assert.equal((await signIn(CODE)).response.user.role, 'buyer');

  for (let attempt = 1; attempt < 5; attempt += 1) {
    await assert.rejects(signIn('111222'), { code: 'OTP_VERIFICATION_INVALID' });
  }
  await assert.rejects(signIn('111222'), { code: 'OTP_LOCKED' });
  await assert.rejects(signIn(CODE), { code: 'OTP_LOCKED' });

  await pg.query('delete from identity.otp_attempts');
  await pg.query(`update identity.users set role = 'admin' where phone = $1`, [PHONE]);
  await assert.rejects(signIn(CODE), { code: 'OTP_SENDER_UNCONFIGURED' });
});

test('against the real schema: a buyer holding a staff role gets no fixed code, at sign-in or deletion', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations'),
  });
  const service = new IdentityService(
    new IdentityRepository(db as never),
    async () => PHONE,
    undefined,
    reviewer,
  );
  await pg.query(
    `with u as (insert into identity.users(phone) values ($1) returning id)
     insert into identity.staff_roles(user_id, staff_role) select id, 'support' from u`,
    [PHONE],
  );

  await assert.rejects(service.sendOtp(PHONE), { code: 'OTP_SENDER_UNCONFIGURED' });
  await assert.rejects(
    service.verifyMsg91AndCreateSession({ phone: PHONE, code: CODE, rememberMe: false }),
    { code: 'OTP_SENDER_UNCONFIGURED' },
  );
  // Account deletion is the one caller that asks for the fixed code.
  await assert.rejects(
    service.verifyFreshOtp(
      { phone: PHONE, code: CODE },
      { ownPhone: PHONE, allowReviewerCode: true },
    ),
    { code: 'OTP_SENDER_UNCONFIGURED' },
  );

  await pg.query('delete from identity.staff_roles');
  assert.equal(
    await service.verifyFreshOtp(
      { phone: PHONE, code: CODE },
      { ownPhone: PHONE, allowReviewerCode: true },
    ),
    PHONE,
  );
});
