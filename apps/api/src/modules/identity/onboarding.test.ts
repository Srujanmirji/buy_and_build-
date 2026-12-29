import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

import { IdentityService, hashSessionToken } from './identity.service.js';
import type { IdentityRepository, OnboardingInput } from './identity.repository.js';

const USER = {
  buyerRole: null,
  disabledAt: null,
  fullName: null,
  id: '11111111-1111-4111-8111-111111111111',
  isOnboarded: false,
  pincode: null,
  phone: '+919845012345',
  role: 'buyer',
} as const;

const ANSWERS: OnboardingInput = {
  buyerRole: 'contractor_pro',
  city: 'Hubballi–Dharwad',
  deliverySpeed: 'express',
  fullName: 'Rajesh Kumar',
  interestedCategories: ['Cement', 'Steel'],
  pincode: '580020',
  whatsappNotifications: true,
};

function buildService(overrides: Partial<IdentityRepository> = {}) {
  const calls: { savedFor?: string; savedInput?: OnboardingInput } = {};
  const repository = {
    async findUserBySessionToken(tokenHash: Buffer) {
      // The service must hash the token; a repository never sees the raw value.
      assert.equal(tokenHash.length, 32);
      return { ...USER, sessionCreatedAt: new Date() };
    },
    async completeOnboarding(userId: string, input: OnboardingInput) {
      calls.savedFor = userId;
      calls.savedInput = input;
      return { ...USER, ...input, isOnboarded: true };
    },
    ...overrides,
  } as unknown as IdentityRepository;

  return { calls, service: new IdentityService(repository, async () => USER.phone) };
}

test('saves the answers and flips the account to onboarded', async () => {
  const { calls, service } = buildService();

  const result = await service.completeOnboarding('a-session-token', ANSWERS);

  assert.equal(calls.savedFor, USER.id);
  assert.deepEqual(calls.savedInput, ANSWERS);
  assert.equal(result.user.isOnboarded, true);
  // The whole point: the next sign-in must not send them back through it.
  assert.equal(result.onboardingRequired, false);
});

test('refuses when no session cookie was sent', async () => {
  const { calls, service } = buildService();

  await assert.rejects(() => service.completeOnboarding(undefined, ANSWERS), /Sign in to continue/);
  assert.equal(calls.savedFor, undefined);
});

test('refuses an unknown, expired or revoked session', async () => {
  // The repository filters expiry and revocation in SQL, so all three arrive
  // here identically as "no row".
  const { calls, service } = buildService({
    async findUserBySessionToken() {
      return null;
    },
  });

  await assert.rejects(
    () => service.completeOnboarding('stale-token', ANSWERS),
    /session has expired/,
  );
  assert.equal(calls.savedFor, undefined);
});

test('refuses a disabled account holding a live cookie', async () => {
  const { calls, service } = buildService({
    async findUserBySessionToken() {
      return { ...USER, disabledAt: new Date(), sessionCreatedAt: new Date() };
    },
  });

  await assert.rejects(
    () => service.completeOnboarding('a-session-token', ANSWERS),
    /account is disabled/,
  );
  assert.equal(calls.savedFor, undefined);
});

test('onboarding writes against the session owner, never a client-supplied id', async () => {
  // Guards the obvious privilege escalation: the user id comes from the session
  // lookup, so a caller cannot onboard — or overwrite — somebody else.
  const { calls, service } = buildService({
    async findUserBySessionToken() {
      return { ...USER, id: '22222222-2222-4222-8222-222222222222', sessionCreatedAt: new Date() };
    },
  });

  await service.completeOnboarding('a-session-token', ANSWERS);

  assert.equal(calls.savedFor, '22222222-2222-4222-8222-222222222222');
});

test('hashSessionToken never returns the raw token', () => {
  const token = 'plain-session-token';
  const hashed = hashSessionToken(token);

  assert.equal(hashed.length, 32);
  assert.deepEqual(hashed, createHash('sha256').update(token).digest());
  assert.ok(!hashed.toString('utf8').includes(token));
});
