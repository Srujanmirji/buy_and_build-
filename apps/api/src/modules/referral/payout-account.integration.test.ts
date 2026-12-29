import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from '../identity/identity.repository.js';
import { IdentityService, OTP_MAX_WRONG_CODES_PER_NUMBER } from '../identity/identity.service.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { lockActiveAccount } from '../identity/account-lock.js';
import { eraseReferralAccount } from './account-erasure.js';
import { ReferralRepository } from './referral.repository.js';
import { createReferralRouter } from './referral.routes.js';
import { ReferralService } from './referral.service.js';

/**
 * An agent's payout bank account, end to end through the routes and against
 * real Postgres: kept encrypted, shown masked, changed only with a fresh code,
 * copied onto each withdrawal, revealed to an admin only on purpose, and erased
 * with the account.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const closers: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

/** A parsed JSON response, read field by field: a missing field is undefined. */
type Json = { readonly [key: string]: Json | undefined };

const NUMBER = '001234567890';
const OTHER_NUMBER = '998877665544';
const CODE = '482913';
const DETAILS = { accountName: 'Asha Rao', accountNumber: NUMBER, ifsc: 'HDFC0001234' };

async function serve({
  hasKey = true,
  auditFails = false,
  deletedDuringCode = false,
}: { hasKey?: boolean; auditFails?: boolean; deletedDuringCode?: boolean } = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const phones = new Map<string, string>();
  let next = 9800000500;
  const user = async () => {
    const phone = `+91${(next += 1)}`;
    const id = (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [phone],
      )
    ).rows[0]!.id;
    phones.set(id, phone);
    return id;
  };
  const agentUser = await user();
  const buyer = await user();
  const admin = await user();
  const stranger = await user();
  await pg.query(
    `insert into referral.agents (code, user_id, agent_name, is_approved) values ('BNBASHA1', $1, 'Asha Rao', true)`,
    [agentUser],
  );

  // The code check is identity's own; only MSG91's answers are made up: a token
  // "otp:<phone>" proves that number, and the texted code is always CODE.
  const codesChecked: string[] = [];
  const codes = new IdentityService(
    new IdentityRepository(db as never),
    async (accessToken) => {
      // The agent deletes their account while the code is being checked.
      if (deletedDuringCode) {
        await pg.query(`update identity.users set disabled_at = now() where id = $1`, [agentUser]);
        await eraseReferralAccount(db as never, agentUser);
      }
      if (!accessToken.startsWith('otp:')) throw new UnauthorizedError('OTP_INVALID', 'Wrong code');
      return accessToken.slice(4);
    },
    {
      send: async () => {},
      verify: async (phone, code) => {
        codesChecked.push(phone);
        if (code === CODE) return phone;
        throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong.');
      },
    },
  );
  // The session cookie is the user id.
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (!token || !phones.has(token)) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in');
      return { id: token, phone: phones.get(token)! };
    },
    requireAdmin: async (token: string | undefined) => {
      if (!token) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in');
      if (token !== admin) throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: token, phone: phones.get(token)! };
    },
    requireRecentStaffRole: async (token: string | undefined) => identity.requireAdmin(token),
    verifyFreshOtp: codes.verifyFreshOtp.bind(codes),
  };
  const audits: { action: string; detail?: unknown; actorUserId: string | null }[] = [];
  const audit = {
    record: async (entry: (typeof audits)[number]) => void audits.push(entry),
    recordBefore: async (entry: (typeof audits)[number]) => {
      if (auditFails) throw new Error('audit table unavailable');
      audits.push(entry);
    },
  };
  const service = new ReferralService(new ReferralRepository(db as never), audit as never, {
    key: hasKey ? randomBytes(32) : null,
    identity,
    lockActiveAccount,
    notifications: new NotificationsService(new NotificationsRepository()),
  });
  const server = createApp(
    pino({ level: 'silent' }),
    undefined,
    createReferralRouter(service, identity as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  closers.push(async () => {
    server.close();
    await once(server, 'close');
  });
  const address = server.address();
  assert(address && typeof address === 'object');

  const call = async (method: string, path: string, as: string, body?: unknown, ip?: string) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/referral${path}`, {
      method,
      headers: {
        cookie: `${SESSION_COOKIE}=${as}`,
        ...(ip ? { 'x-real-ip': ip } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      cacheControl: response.headers.get('cache-control'),
      status: response.status,
      text,
      body: text ? (JSON.parse(text) as Json) : null,
    };
  };
  const setAccount = (details: Record<string, unknown>, as = agentUser) =>
    call('PUT', '/me/payout-account', as, { ...details, accessToken: `otp:${phones.get(as)}` });

  /** One approved listing's award, and a threshold it reaches. */
  const earn = async () => {
    await pg.exec(`update referral.settings set withdrawal_threshold_points = 400`);
    await pg.query(
      `insert into referral.ledger_entries (agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note)
       values ('BNBASHA1', 'earn', 400, gen_random_uuid(), 'property', $1, 'Listing approved')`,
      [buyer],
    );
  };
  const agentRow = async () =>
    (
      await pg.query<Record<string, string | null>>(
        `select payout_account_name, payout_account_number, payout_account_enc, payout_account_last4, payout_ifsc
           from referral.agents where code = 'BNBASHA1'`,
      )
    ).rows[0]!;
  const withdrawalRow = async () =>
    (
      await pg.query<Record<string, string | null>>(
        `select id, payout_name, payout_last4, payout_ifsc, payout_account_enc, transfer_reference
           from referral.withdrawals`,
      )
    ).rows[0]!;

  return {
    admin,
    agentUser,
    call,
    codes,
    codesChecked,
    db,
    earn,
    pg,
    phones,
    setAccount,
    stranger,
    agentRow,
    withdrawalRow,
    audits,
  };
}

test('an agent with no account on file is told so, and cannot withdraw', async () => {
  const app = await serve();
  await app.earn();

  assert.deepEqual((await app.call('GET', '/me/payout-account', app.agentUser)).body, {
    account: null,
  });
  assert.equal(
    (await app.call('GET', '/me', app.agentUser)).body?.withdrawalBlockedReason,
    'no_payout_account',
  );

  const refused = await app.call('POST', '/withdrawals', app.agentUser);
  assert.equal(refused.status, 409);
  assert.equal(refused.body?.code, 'WITHDRAWAL_NOT_ALLOWED');
});

test('setting an account needs a fresh code for this account’s own number', async () => {
  const app = await serve();

  const noCode = await app.call('PUT', '/me/payout-account', app.agentUser, DETAILS);
  assert.equal(noCode.status, 400);
  assert.equal(noCode.body?.code, 'OTP_REQUIRED');

  const strangersCode = await app.call('PUT', '/me/payout-account', app.agentUser, {
    ...DETAILS,
    accessToken: 'otp:+919999999999',
  });
  assert.equal(strangersCode.status, 403);
  assert.equal(strangersCode.body?.code, 'OTP_WRONG_NUMBER');

  assert.equal((await app.agentRow()).payout_account_enc, null);
});

test('an agent guessing codes for another number is refused before any is checked', async () => {
  const app = await serve();
  const victim = app.phones.get(app.stranger)!;
  const [agentIp, victimIp] = ['203.0.113.9', '198.51.100.1'];
  await app.codes.sendOtp(victim, agentIp);
  const save = (phone: string, code: string, ip: string) =>
    app.call('PUT', '/me/payout-account', app.agentUser, { ...DETAILS, phone, code }, ip);

  for (let guess = 0; guess <= OTP_MAX_WRONG_CODES_PER_NUMBER; guess += 1) {
    const refused = await save(victim, '000000', agentIp);
    assert.equal(refused.status, 403);
    assert.equal(refused.body?.code, 'OTP_WRONG_NUMBER');
  }
  assert.deepEqual(app.codesChecked, []);
  assert.equal(
    await app.codes.verifyFreshOtp(
      { phone: victim, code: CODE },
      { ownPhone: victim, visitor: victimIp },
    ),
    victim,
  );

  // Somebody else's guesses at the agent's own number do not lock the agent out.
  const own = app.phones.get(app.agentUser)!;
  await app.codes.sendOtp(own, agentIp);
  for (let guess = 0; guess < 5; guess += 1) await save(own, '000000', victimIp);
  assert.equal((await save(own, CODE, victimIp)).status, 429);
  assert.equal((await save(own, CODE, agentIp)).status, 200);
});

test('a saved account is stored encrypted and shown only as its last four digits', async () => {
  const app = await serve();

  const saved = await app.setAccount(DETAILS);
  assert.equal(saved.status, 200);
  assert.equal(saved.body?.accountLast4, '7890');
  assert.equal(saved.body?.accountName, 'Asha Rao');
  assert.equal(saved.body?.ifsc, 'HDFC0001234');
  assert.ok(!saved.text.includes(NUMBER));

  const row = await app.agentRow();
  assert.match(row.payout_account_enc ?? '', /^v1:/);
  assert.ok(!JSON.stringify(row).includes(NUMBER));
  assert.equal(row.payout_account_number, null);
  assert.equal(row.payout_account_last4, '7890');

  const read = await app.call('GET', '/me/payout-account', app.agentUser);
  assert.equal(read.body?.account?.accountLast4, '7890');
  assert.ok(!read.text.includes(NUMBER));
  assert.ok(!(await app.call('GET', '/me', app.agentUser)).text.includes(NUMBER));
});

test('every change is audited without the number, and the agent is told in their inbox', async () => {
  const app = await serve();

  await app.setAccount(DETAILS);

  const change = app.audits.find((entry) => entry.action === 'agent.payout_account.changed');
  assert.ok(change);
  assert.equal(change.actorUserId, app.agentUser);
  assert.ok(!JSON.stringify(app.audits).includes(NUMBER));

  const inbox = (
    await app.pg.query<{ kind: string; title: string; body: string }>(
      `select kind, title, body from notifications.notifications where user_id = $1`,
      [app.agentUser],
    )
  ).rows;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0]?.kind, 'payout_account_changed');
  // It is shown on the lock screen, so not even the last four digits.
  assert.equal(inbox[0]?.title, 'Your payout bank account was changed');
  assert.equal(inbox[0]?.body, 'If you did not do this, contact support straight away.');
});

test('bad details are refused by name, and someone who is not an agent cannot save any', async () => {
  const app = await serve();

  const badIfsc = await app.setAccount({ ...DETAILS, ifsc: 'HDFC1001234' });
  assert.equal(badIfsc.status, 400);
  assert.equal(badIfsc.body?.code, 'INVALID_IFSC');

  const notAgent = await app.setAccount(DETAILS, app.stranger);
  assert.equal(notAgent.status, 404);
  assert.equal(notAgent.body?.code, 'NOT_A_REFERRAL_AGENT');
});

test('without the encryption key nothing is stored, and the agent is told it is unavailable', async () => {
  const app = await serve({ hasKey: false });

  const refused = await app.setAccount(DETAILS);
  assert.equal(refused.status, 503);
  assert.equal(refused.body?.code, 'PAYOUT_ACCOUNTS_UNAVAILABLE');
  assert.equal((await app.agentRow()).payout_account_enc, null);

  const reveal = await app.call(
    'GET',
    '/admin/withdrawals/00000000-0000-4000-8000-000000000000/payout-account',
    app.admin,
  );
  assert.equal(reveal.status, 503);
});

test('a withdrawal for an agent whose account is gone is never created, and nothing is debited', async () => {
  // The service checks first; this is the request racing a removal.
  const app = await serve();
  await app.earn();

  assert.equal(
    await new ReferralRepository(app.db as never).createWithdrawal('BNBASHA1', 400),
    null,
  );
  const counts = (
    await app.pg.query<{ withdrawals: number; debits: number }>(
      `select (select count(*)::int from referral.withdrawals) as withdrawals,
              (select count(*)::int from referral.ledger_entries where entry_type = 'withdrawal') as debits`,
    )
  ).rows[0];
  assert.deepEqual(counts, { withdrawals: 0, debits: 0 });
});

test('a withdrawal keeps the account it was asked to, whatever the agent changes later', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);

  assert.equal((await app.call('POST', '/withdrawals', app.agentUser)).status, 201);
  await app.setAccount({
    accountName: 'Somebody Else',
    accountNumber: OTHER_NUMBER,
    ifsc: 'ICIC0004321',
  });

  const { id } = await app.withdrawalRow();
  const revealed = await app.call('GET', `/admin/withdrawals/${id}/payout-account`, app.admin);
  assert.equal(revealed.status, 200);
  assert.deepEqual(revealed.body, {
    accountName: 'Asha Rao',
    accountNumber: NUMBER,
    ifsc: 'HDFC0001234',
  });
});

test('the admin list names the payee masked; the full number is revealed only on purpose, and logged', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();

  const overview = await app.call('GET', '/admin/overview', app.admin);
  assert.deepEqual(overview.body?.pendingWithdrawals?.[0]?.payee, {
    accountName: 'Asha Rao',
    accountLast4: '7890',
    ifsc: 'HDFC0001234',
  });
  assert.ok(!overview.text.includes(NUMBER));

  assert.equal(
    (await app.call('GET', `/admin/withdrawals/${id}/payout-account`, app.agentUser)).status,
    403,
  );

  await app.call('GET', `/admin/withdrawals/${id}/payout-account`, app.admin);
  const viewed = app.audits.find((entry) => entry.action === 'withdrawal.payout_account.viewed');
  assert.ok(viewed);
  assert.equal(viewed.actorUserId, app.admin);
  assert.ok(!JSON.stringify(viewed).includes(NUMBER));
});

test('marking a withdrawal paid needs the bank reference, and then forgets the full number', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();

  const noReference = await app.call('PATCH', `/admin/withdrawals/${id}`, app.admin, {
    status: 'paid',
  });
  assert.equal(noReference.status, 400);
  assert.equal(noReference.body?.code, 'TRANSFER_REFERENCE_REQUIRED');

  const paid = await app.call('PATCH', `/admin/withdrawals/${id}`, app.admin, {
    status: 'paid',
    transferReference: 'UTR123456789',
  });
  assert.equal(paid.status, 200);

  const row = await app.withdrawalRow();
  assert.equal(row.payout_account_enc, null);
  assert.equal(row.transfer_reference, 'UTR123456789');
  assert.equal(row.payout_last4, '7890');
  assert.equal(
    (await app.call('GET', `/admin/withdrawals/${id}/payout-account`, app.admin)).status,
    404,
  );

  // The agent can match it to their bank statement.
  const mine = await app.call('GET', '/me', app.agentUser);
  assert.equal(mine.body?.withdrawals?.[0]?.transferReference, 'UTR123456789');
});

test('a rejected withdrawal forgets the full number too', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();

  await app.call('PATCH', `/admin/withdrawals/${id}`, app.admin, {
    status: 'rejected',
    note: 'Name does not match',
  });

  assert.equal((await app.withdrawalRow()).payout_account_enc, null);
});

test('deleting the account erases the bank details and keeps only the payment record', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();
  await app.call('PATCH', `/admin/withdrawals/${id}`, app.admin, {
    status: 'paid',
    transferReference: 'UTR123456789',
  });

  await eraseReferralAccount(app.db as never, app.agentUser);

  const agent = await app.agentRow();
  assert.deepEqual(
    [
      agent.payout_account_name,
      agent.payout_account_enc,
      agent.payout_account_last4,
      agent.payout_ifsc,
    ],
    [null, null, null, null],
  );
  const kept = await app.withdrawalRow();
  assert.equal(kept.payout_last4, '7890');
  assert.equal(kept.payout_ifsc, 'HDFC0001234');
  assert.equal(kept.transfer_reference, 'UTR123456789');
  assert.equal(kept.payout_name, null);
});

test('a full number is shown only once its viewing is recorded, and never cached', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();

  const revealed = await app.call('GET', `/admin/withdrawals/${id}/payout-account`, app.admin);
  assert.equal(revealed.status, 200);
  assert.match(revealed.cacheControl ?? '', /no-store/);
  assert.match(
    (await app.call('GET', '/me/payout-account', app.agentUser)).cacheControl ?? '',
    /no-store/,
  );
});

test('if the viewing cannot be recorded, the number is not shown', async () => {
  const app = await serve({ auditFails: true });
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();

  const refused = await app.call('GET', `/admin/withdrawals/${id}/payout-account`, app.admin);
  assert.equal(refused.status, 503);
  assert.ok(!refused.text.includes(NUMBER));
});

test('a bank reference too short once trimmed is refused as a bad request, not a crash', async () => {
  const app = await serve();
  await app.earn();
  await app.setAccount(DETAILS);
  await app.call('POST', '/withdrawals', app.agentUser);
  const { id } = await app.withdrawalRow();

  const padded = await app.call('PATCH', `/admin/withdrawals/${id}`, app.admin, {
    status: 'paid',
    transferReference: '  AB1  ',
  });
  assert.equal(padded.status, 400);
  assert.equal(padded.body?.code, 'TRANSFER_REFERENCE_REQUIRED');
});

test('a save that races a deletion writes nothing back once the account is gone', async () => {
  const app = await serve({ deletedDuringCode: true });

  const refused = await app.setAccount(DETAILS);
  assert.equal(refused.status, 401);
  assert.equal(refused.body?.code, 'ACCOUNT_DISABLED');

  const row = await app.agentRow();
  assert.equal(row.payout_account_enc, null);
  assert.equal(row.payout_account_last4, null);
  const inbox = await app.pg.query(`select 1 from notifications.notifications where user_id = $1`, [
    app.agentUser,
  ]);
  assert.equal(inbox.rows.length, 0);
});
