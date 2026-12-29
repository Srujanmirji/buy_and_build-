import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { StaffRole } from '@buybuild/contracts/types';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';

import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { IdentityRepository, type IdentityUser } from './identity.repository.js';
import { IdentityService } from './identity.service.js';
import {
  effectiveStaffRoles,
  hasAnyStaffRole,
  parseHeadAdminPhones,
} from './staff-roles.js';

const track = closeAfterEach();

function makeUser(overrides: Partial<IdentityUser> = {}): IdentityUser {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    phone: '+919845012345',
    fullName: 'Test Person',
    role: 'buyer',
    buyerRole: null,
    pincode: null,
    isOnboarded: true,
    disabledAt: null,
    blockedAt: null,
    blockedReason: null,
    staffRoles: [],
    ...overrides,
  };
}

function serviceFor(user: IdentityUser) {
  const repository = {
    async findUserBySessionToken() {
      return { ...user, sessionCreatedAt: new Date() };
    },
    async findOrCreateVerifiedUser() {
      return user;
    },
    async findOtpLock() {
      return null;
    },
    async clearOtpAttempts() {},
    async createSession() {},
  } as unknown as IdentityRepository;

  const service = new IdentityService(
    repository,
    async () => user.phone,
    undefined,
    undefined,
  );
  return { service };
}

test('parseHeadAdminPhones normalises Indian mobile numbers and deduplicates', () => {
  assert.deepEqual(parseHeadAdminPhones('98000 99999, +91 98000-99999, 9845012345'), [
    '+919800099999',
    '+919845012345',
  ]);
  assert.deepEqual(parseHeadAdminPhones(''), []);
  assert.deepEqual(parseHeadAdminPhones(undefined), []);
});

test('effectiveStaffRoles merges explicit staffRoles with legacy admin and verifier roles', () => {
  assert.deepEqual(effectiveStaffRoles(makeUser({ role: 'admin', staffRoles: [] })), [
    'head_admin',
  ]);
  assert.deepEqual(effectiveStaffRoles(makeUser({ role: 'verifier', staffRoles: [] })), [
    'verifier',
  ]);
  assert.deepEqual(
    effectiveStaffRoles(makeUser({ role: 'buyer', staffRoles: ['verifier', 'moderator'] })),
    ['verifier', 'moderator'],
  );
  assert.equal(hasAnyStaffRole(['head_admin'], ['finance']), true);
  assert.equal(hasAnyStaffRole(['moderator'], ['finance']), false);
});

test('requireStaffRole allows head_admin everywhere and restricts subgroups to their roles', async () => {
  const headAdmin = serviceFor(makeUser({ staffRoles: ['head_admin'] })).service;
  for (const target of [
    'head_admin',
    'finance',
    'moderator',
    'verifier',
    'catalogue_ops',
    'support',
  ] as StaffRole[]) {
    const u = await headAdmin.requireStaffRole('token', [target]);
    assert.ok(u.staffRoles.includes('head_admin'));
  }

  const finance = serviceFor(makeUser({ staffRoles: ['finance'] })).service;
  await finance.requireStaffRole('token', ['finance']);
  await assert.rejects(
    finance.requireStaffRole('token', ['head_admin']),
    (err: unknown) => err instanceof ForbiddenError && err.code === 'STAFF_ROLE_REQUIRED',
  );
  await assert.rejects(
    finance.requireStaffRole('token', ['moderator']),
    (err: unknown) => err instanceof ForbiddenError && err.code === 'STAFF_ROLE_REQUIRED',
  );

  const dual = serviceFor(makeUser({ staffRoles: ['verifier', 'moderator'] })).service;
  await dual.requireStaffRole('token', ['verifier']);
  await dual.requireStaffRole('token', ['moderator']);
  await assert.rejects(
    dual.requireStaffRole('token', ['finance']),
    (err: unknown) => err instanceof ForbiddenError && err.code === 'STAFF_ROLE_REQUIRED',
  );
});

test('requireAnyStaff admits any staff role and refuses buyers, agents, and drivers', async () => {
  const support = serviceFor(makeUser({ staffRoles: ['support'] })).service;
  await support.requireAnyStaff('token');

  for (const role of ['buyer', 'agent', 'driver'] as const) {
    const nonStaff = serviceFor(makeUser({ role, staffRoles: [] })).service;
    await assert.rejects(
      nonStaff.requireAnyStaff('token'),
      (err: unknown) => err instanceof ForbiddenError && err.code === 'STAFF_ROLE_REQUIRED',
    );
  }
});

test('blocked account can pass requireUser (read-only/support) but fails requireNotBlocked with 403 ACCOUNT_BLOCKED', async () => {
  const blocked = serviceFor(
    makeUser({
      blockedAt: new Date('2026-12-16T00:00:00Z'),
      blockedReason: 'Repeated spam listings',
    }),
  ).service;

  const authed = await blocked.requireUser('token');
  assert.equal(authed.blockedReason, 'Repeated spam listings');

  assert.throws(
    () => blocked.requireNotBlocked(authed),
    (err: unknown) =>
      err instanceof ForbiddenError &&
      err.code === 'ACCOUNT_BLOCKED' &&
      err.message.includes('Repeated spam listings'),
  );
});

test('disabled account is refused at requireUser with 401 ACCOUNT_DISABLED', async () => {
  const disabled = serviceFor(makeUser({ disabledAt: new Date() })).service;
  await assert.rejects(
    disabled.requireUser('token'),
    (err: unknown) => err instanceof UnauthorizedError && err.code === 'ACCOUNT_DISABLED',
  );
});

test('HEAD_ADMIN_PHONES grants head_admin at runtime only: removing the number revokes it', async () => {
  const phone = '+919999900001';
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations'),
  });
  const serviceWith = (phones: readonly string[]) =>
    new IdentityService(
      new IdentityRepository(db as never),
      async () => phone,
      undefined,
      undefined,
      phones,
    );

  const listed = serviceWith([phone]);
  const session = await listed.verifyMsg91AndCreateSession({ accessToken: 'ok', rememberMe: false });
  assert.deepEqual(session.response.user.staffRoles, ['head_admin']);
  assert.deepEqual((await listed.requireUser(session.sessionToken)).staffRoles, ['head_admin']);
  assert.equal((await pg.query('select 1 from identity.staff_roles')).rows.length, 0);

  assert.deepEqual((await serviceWith([]).requireUser(session.sessionToken)).staffRoles, []);
});
