import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express, { type ErrorRequestHandler } from 'express';

import { phoneChangeFollowers } from '../../account-deletion-modules.js';
import { eraseRevealsAccount } from '../reveals/account-erasure.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { IdentityRepository } from './identity.repository.js';
import { createIdentityRouter } from './identity.routes.js';
import { IdentityService } from './identity.service.js';
import { PhoneChangeService } from './phone-change.service.js';

/** Changing the number an account signs in with, against real migrations. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const OLD = '+919845000001';
const NEW = '+919845000002';
const THIRD = '+919845000003';
const HEAD = '+919845000077';
const REVIEWER = '+919845000088';
const REVIEW_CODE = '804713';
const CODE = '123456';

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const sent: string[] = [];
  const repository = new IdentityRepository(db as never);
  // The "access token" is the number it proves, so a test can sign in as anyone.
  const identity = new IdentityService(
    repository,
    async (token) => token,
    {
      send: async (phone) => void sent.push(phone),
      verify: async (phone, code) => {
        if (code !== CODE) {
          throw new UnauthorizedError(
            'OTP_VERIFICATION_INVALID',
            'That code is wrong or has expired.',
          );
        }
        return phone;
      },
    },
    { phone: REVIEWER, code: REVIEW_CODE },
    [HEAD],
  );
  const service = new PhoneChangeService(
    identity,
    repository,
    new NotificationsService(new NotificationsRepository()),
    phoneChangeFollowers,
  );

  const signIn = async (phone: string) => {
    const session = await identity.verifyMsg91AndCreateSession({
      accessToken: phone,
      rememberMe: true,
    });
    return { id: session.response.user.id, token: session.sessionToken };
  };
  /** Enters the code texted to the number the account has now. */
  const confirm = async (token: string) => {
    const { phone } = await identity.requireUser(token);
    await identity.sendOtp(phone, 'here');
    sent.pop();
    await service.confirmCurrent(token, CODE, 'here');
  };
  const move = async (token: string, phone: string) => {
    await confirm(token);
    await service.requestCode(token, phone, 'here');
    return service.change(token, { phone, code: CODE }, 'here');
  };
  const rows = async <T>(sql: string, params: unknown[] = []) =>
    (await pg.query<T>(sql, params)).rows;
  const phoneOf = async (id: string) =>
    (await rows<{ phone: string }>(`select phone from identity.users where id = $1`, [id]))[0]!
      .phone;

  return { pg, db, identity, service, sent, signIn, confirm, move, rows, phoneOf };
}

test('the account moves to the new number: it signs in with it, and the old one starts afresh', async () => {
  const { identity, service, sent, signIn, confirm, rows } = await setup();
  const here = await signIn(OLD);
  const elsewhere = await signIn(OLD);
  await identity.updateProfile(here.token, { fullName: 'Asha Patil' });

  await confirm(here.token);
  const asked = await service.requestCode(here.token, '98450 00002', 'here');
  assert.equal(asked.allowed, true);
  assert.deepEqual(sent, [NEW]);
  const profile = await service.change(here.token, { phone: '9845000002', code: CODE }, 'here');
  assert.equal(profile.phone, NEW);
  assert.equal(profile.fullName, 'Asha Patil');

  await identity.requireUser(here.token);
  await assert.rejects(identity.requireUser(elsewhere.token), { code: 'SESSION_INVALID' });
  assert.equal((await signIn(NEW)).id, here.id);
  const stranger = await signIn(OLD);
  assert.notEqual(stranger.id, here.id);
  assert.equal((await identity.getProfile(stranger.token)).fullName, null);

  const notices = await rows<{
    user_id: string;
    kind: string;
    title: string;
    body: string;
    link: string;
  }>(`select user_id, kind, title, body, link from notifications.notifications`);
  assert.deepEqual(notices, [
    {
      user_id: here.id,
      kind: 'phone_changed',
      title: 'Your phone number was changed',
      body: 'If this was not you, contact support.',
      link: '/support',
    },
  ]);
  assert.deepEqual(
    await rows(`select actor_user_id, action, subject_type, subject_id, detail from audit.entries`),
    [
      {
        actor_user_id: here.id,
        action: 'account.phone_changed',
        subject_type: 'user',
        subject_id: here.id,
        detail: {},
      },
    ],
  );
  // The new number's counts start clean, as after a sign-in.
  assert.deepEqual(await rows(`select 1 from identity.otp_challenges where phone = $1`, [NEW]), []);
});

test('a session alone cannot move the account: the current number has to answer first', async () => {
  const { identity, service, sent, signIn, phoneOf, rows } = await setup();
  const me = await signIn(OLD);
  const elsewhere = await signIn(OLD);
  const refused = { statusCode: 403, code: 'PHONE_NOT_CONFIRMED' };

  await assert.rejects(service.requestCode(me.token, NEW, 'here'), refused);
  assert.deepEqual(sent, [], 'nothing is texted before that');
  await identity.sendOtp(NEW, 'here');
  await assert.rejects(service.change(me.token, { phone: NEW, code: CODE }, 'here'), refused);

  await identity.sendOtp(OLD, 'here');
  await assert.rejects(service.confirmCurrent(me.token, '000000', 'here'), {
    code: 'OTP_VERIFICATION_INVALID',
  });
  await assert.rejects(service.requestCode(me.token, NEW, 'here'), refused);

  await service.confirmCurrent(me.token, CODE, 'here');
  await assert.rejects(service.requestCode(elsewhere.token, NEW, 'here'), refused, 'one session only');

  await rows(`update identity.sessions set phone_confirmed_at = now() - interval '16 minutes'`);
  await assert.rejects(service.change(me.token, { phone: NEW, code: CODE }, 'here'), refused);
  assert.equal(await phoneOf(me.id), OLD);

  await identity.sendOtp(OLD, 'here');
  await service.confirmCurrent(me.token, CODE, 'here');
  await service.change(me.token, { phone: NEW, code: CODE }, 'here');
  assert.equal(await phoneOf(me.id), NEW);
  // Spent: the next change asks the number the account has now.
  await assert.rejects(service.requestCode(me.token, THIRD, 'here'), refused);
});

test('the number already in use is told only after a correct code', async () => {
  const { service, sent, signIn, confirm, phoneOf, rows } = await setup();
  await signIn(NEW);
  const me = await signIn(OLD);
  await confirm(me.token);

  // The code step answers as it does for a free number, so it looks nothing up.
  const taken = await service.requestCode(me.token, NEW, 'here');
  const free = await service.requestCode(me.token, THIRD, 'here');
  assert.deepEqual(taken, free);
  assert.deepEqual(sent, [NEW, THIRD]);

  await assert.rejects(service.change(me.token, { phone: NEW, code: '000000' }, 'here'), {
    code: 'OTP_VERIFICATION_INVALID',
  });
  await assert.rejects(service.change(me.token, { phone: NEW, code: CODE }, 'here'), {
    statusCode: 409,
    code: 'PHONE_IN_USE',
    message: 'That number already has an account. Sign in with it instead, or use another number.',
  });
  assert.equal(await phoneOf(me.id), OLD);
  assert.deepEqual(await rows(`select 1 from audit.entries`), []);
  assert.deepEqual(await rows(`select 1 from notifications.notifications`), []);
});

test('wrong codes are counted and lock, and no code is checked without a text', async () => {
  const { service, signIn, confirm, phoneOf } = await setup();
  const me = await signIn(OLD);
  await confirm(me.token);

  await assert.rejects(service.change(me.token, { phone: NEW, code: CODE }, 'here'), {
    code: 'OTP_VERIFICATION_INVALID',
  });
  await service.requestCode(me.token, NEW, 'here');
  for (let attempt = 1; attempt < 5; attempt += 1) {
    await assert.rejects(service.change(me.token, { phone: NEW, code: '000000' }, 'here'), {
      code: 'OTP_VERIFICATION_INVALID',
    });
  }
  await assert.rejects(service.change(me.token, { phone: NEW, code: '000000' }, 'here'), {
    code: 'OTP_LOCKED',
  });
  await assert.rejects(service.change(me.token, { phone: NEW, code: CODE }, 'here'), {
    code: 'OTP_LOCKED',
  });
  assert.equal(await phoneOf(me.id), OLD);
});

test('the same number, a foreign one and no session are refused before any text', async () => {
  const { service, sent, signIn } = await setup();
  const me = await signIn(OLD);

  await assert.rejects(service.requestCode(me.token, '9845000001', 'here'), {
    statusCode: 400,
    code: 'PHONE_UNCHANGED',
  });
  await assert.rejects(service.change(me.token, { phone: OLD, code: CODE }, 'here'), {
    code: 'PHONE_UNCHANGED',
  });
  await assert.rejects(service.requestCode(me.token, '+14155550100', 'here'), {
    code: 'PHONE_NOT_SUPPORTED',
  });
  await assert.rejects(service.requestCode(undefined, NEW, 'here'), { code: 'SESSION_REQUIRED' });
  assert.deepEqual(sent, []);
});

test('staff, delivery, head admin, reviewer and blocked accounts cannot change their number', async () => {
  const { service, sent, signIn, rows } = await setup();
  const refused = async (token: string, code: string) => {
    await assert.rejects(service.requestCode(token, NEW, 'here'), { statusCode: 403, code });
    await assert.rejects(service.change(token, { phone: NEW, code: CODE }, 'here'), {
      statusCode: 403,
      code,
    });
    await assert.rejects(service.confirmCurrent(token, CODE, 'here'), { statusCode: 403, code });
  };

  for (const [index, role] of ['admin', 'driver', 'verifier', 'agent'].entries()) {
    const account = await signIn(`+91984500010${index}`);
    await rows(`update identity.users set role = $2 where id = $1`, [account.id, role]);
    await refused(account.token, 'PHONE_CHANGE_NOT_ALLOWED');
  }
  const support = await signIn('+919845000111');
  await rows(`insert into identity.staff_roles (user_id, staff_role) values ($1, 'support')`, [
    support.id,
  ]);
  await refused(support.token, 'PHONE_CHANGE_NOT_ALLOWED');
  await refused((await signIn(HEAD)).token, 'PHONE_CHANGE_NOT_ALLOWED');
  await refused((await signIn(REVIEWER)).token, 'PHONE_CHANGE_NOT_ALLOWED');

  const blocked = await signIn('+919845000122');
  await rows(
    `update identity.users set blocked_at = now(), blocked_reason = 'spam' where id = $1`,
    [blocked.id],
  );
  await refused(blocked.token, 'ACCOUNT_BLOCKED');
  assert.deepEqual(sent, []);
});

test('a role or a block given while the code is checked still refuses the change', async () => {
  for (const [statement, code] of [
    [
      `insert into identity.staff_roles (user_id, staff_role) values ($1, 'finance')`,
      'PHONE_CHANGE_NOT_ALLOWED',
    ],
    [
      `update identity.users set blocked_at = now(), blocked_reason = 'spam' where id = $1`,
      'ACCOUNT_BLOCKED',
    ],
    [`update identity.users set phone = '+919845000009' where id = $1`, 'PHONE_CHANGE_CONFLICT'],
  ] as const) {
    const { identity, service, signIn, confirm, rows } = await setup();
    const me = await signIn(OLD);
    await confirm(me.token);
    await service.requestCode(me.token, NEW, 'here');
    const check = identity.verifyFreshOtp.bind(identity);
    identity.verifyFreshOtp = async (...args) => {
      const phone = await check(...args);
      await rows(statement, [me.id]);
      return phone;
    };
    await assert.rejects(service.change(me.token, { phone: NEW, code: CODE }, 'here'), { code });
    assert.deepEqual(await rows(`select 1 from identity.users where phone = $1`, [NEW]), []);
  }
});

test('nobody can move to a head admin number or take the reviewers’ one', async () => {
  const { service, sent, signIn, confirm, phoneOf, rows } = await setup();
  const me = await signIn(OLD);
  await confirm(me.token);
  // Not even an ordinary account: the one a real text could be sent for.
  const reviewerAccount = await signIn(REVIEWER);
  await rows(`update identity.users set role = 'admin' where id = $1`, [reviewerAccount.id]);

  await service.requestCode(me.token, HEAD, 'here');
  // No account holds it, so only the list stands between this and a head admin.
  await assert.rejects(service.change(me.token, { phone: HEAD, code: CODE }, 'here'), {
    code: 'PHONE_IN_USE',
  });

  assert.equal((await service.requestCode(me.token, REVIEWER, 'here')).allowed, true);
  await assert.rejects(service.change(me.token, { phone: REVIEWER, code: REVIEW_CODE }, 'here'), {
    code: 'OTP_VERIFICATION_INVALID',
  });
  assert.deepEqual(sent, [HEAD], 'the reviewers’ number is never texted');

  assert.equal(await phoneOf(me.id), OLD);
});

test('three changes in thirty days, then no more', async () => {
  const { move, signIn, phoneOf, rows } = await setup();
  const me = await signIn(OLD);
  for (const phone of [NEW, THIRD, '+919845000004']) await move(me.token, phone);

  await assert.rejects(move(me.token, '+919845000005'), {
    statusCode: 429,
    code: 'PHONE_CHANGE_LIMIT',
    retryAfterSeconds: 30 * 24 * 60 * 60,
  });
  assert.equal(await phoneOf(me.id), '+919845000004');

  // The audit trail refuses edits, so age is made by taking its guard off.
  await rows(`alter table audit.entries disable trigger all`);
  await rows(`update audit.entries set created_at = now() - interval '31 days'`);
  await move(me.token, '+919845000005');
  assert.equal(await phoneOf(me.id), '+919845000005');
});

test('the three routes take the current number’s code, a new number, then its code', async (t) => {
  const { identity, service, signIn } = await setup();
  const me = await signIn(OLD);
  const onError: ErrorRequestHandler = (error, _request, response, _next) => {
    response.status(error.statusCode ?? 500).json({ code: error.code });
  };
  const server = express()
    .use(express.json())
    .use(createIdentityRouter(identity, undefined, service))
    .use(onError)
    .listen(0);
  t.after(() => server.close());
  const post = async (path: string, body: object) => {
    const response = await fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${me.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  };

  await identity.sendOtp(OLD, 'here');
  assert.equal((await post('/me/phone/confirm', {})).status, 400);
  assert.deepEqual(await post('/me/phone/confirm', { code: CODE }), { status: 204, body: null });
  assert.equal((await post('/me/phone/code', {})).status, 400);
  assert.equal((await post('/me/phone', { phone: NEW })).status, 400);
  assert.deepEqual(await post('/me/phone/code', { phone: NEW }), {
    status: 200,
    body: { allowed: true, remaining: 2, retryAfterSeconds: 0 },
  });
  const changed = await post('/me/phone', { phone: NEW, code: CODE });
  assert.equal(changed.status, 200);
  assert.equal((changed.body as { phone: string }).phone, NEW);
});

test('copies taken from the account number follow it, so deletion still finds them', async () => {
  const { db, signIn, move, rows } = await setup();
  const me = await signIn(OLD);
  const buyer = await signIn(THIRD);
  await rows(
    `insert into reveals.contact_reveals (user_id, subject_type, subject_code, subject_name, phone, secondary_phone)
     values ($1, 'listing', 'PROP-1', 'Flat', $2, $3)`,
    [buyer.id, OLD, HEAD],
  );
  await rows(
    `insert into trades.provider_enquiries (name, phone, email) values ('typed', '9845000001', 'a@example.test')`,
  );

  await move(me.token, NEW);

  const reveals = () => rows(`select phone, secondary_phone from reveals.contact_reveals`);
  assert.deepEqual(await reveals(), [{ phone: NEW, secondary_phone: HEAD }]);
  // Typed on a public form, so it stays as typed.
  assert.deepEqual(await rows(`select phone from trades.provider_enquiries`), [{ phone: '9845000001' }]);

  await (db as never as { transaction: (run: (tx: never) => Promise<unknown>) => Promise<unknown> }).transaction(
    (tx) => eraseRevealsAccount(tx, me.id, NEW),
  );
  assert.deepEqual(await reveals(), []);
});
