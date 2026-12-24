import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { IdentityRepository } from './identity.repository.js';
import { IdentityService, normalisePhone, OTP_MAX_REQUESTS } from './identity.service.js';

/**
 * MSG91's widget sends the OTP from the browser, so the server never sees the
 * send. The count therefore cannot live in the page — a locked-out attacker
 * would simply refresh.
 */
function buildService(overrides: Record<string, unknown> = {}) {
  const seen: { phone?: string } = {};
  const repository = {
    async recordOtpRequest(phone: string) {
      seen.phone = phone;
      return { lockedUntil: null, requestCount: 1 };
    },
    async findOtpLock() {
      return null;
    },
    async clearOtpAttempts() {},
    ...overrides,
  } as unknown as IdentityRepository;

  return { service: new IdentityService(repository, async () => '+919845012345'), seen };
}

test('a number written four ways is counted as one number', () => {
  // A limit that treated these as separate numbers would not be a limit.
  for (const written of ['9845012345', '98450 12345', '+91-98450-12345', '919845012345']) {
    assert.equal(normalisePhone(written), '+919845012345', written);
  }
});

test('requests are counted against the normalised number', async () => {
  const { service, seen } = buildService();

  await service.requestOtp('98450 12345');

  assert.equal(seen.phone, '+919845012345');
});

test('reports how many codes are left', async () => {
  const { service } = buildService({
    async recordOtpRequest() {
      return { lockedUntil: null, requestCount: 2 };
    },
  });

  const result = await service.requestOtp('+919845012345');

  assert.equal(result.allowed, true);
  assert.equal(result.remaining, OTP_MAX_REQUESTS - 2);
});

test('a locked number is refused, with how long to wait', async () => {
  const lockedUntil = new Date(Date.now() + 42 * 60_000);
  const { service } = buildService({
    async recordOtpRequest() {
      return { lockedUntil, requestCount: 4 };
    },
  });

  const result = await service.requestOtp('+919845012345');

  assert.equal(result.allowed, false);
  assert.ok(result.retryAfterSeconds > 2400, 'roughly 42 minutes remain');
});

test('a lock that has expired is not a lock', async () => {
  const { service } = buildService({
    async recordOtpRequest() {
      return { lockedUntil: new Date(Date.now() - 1_000), requestCount: 1 };
    },
  });

  assert.equal((await service.requestOtp('+919845012345')).allowed, true);
});

test('a number MSG91 has already proven signs in even while codes for it are locked', async () => {
  // Anyone can lock a number they do not own: asking for codes and sending
  // wrong ones needs no session. The lock stops guessing at a code, and an
  // access token is not a guess.
  const { service } = buildService({
    async findOtpLock() {
      return new Date(Date.now() + 30 * 60_000);
    },
    async findOrCreateVerifiedUser() {
      return { id: 'u1', phone: '+919845012345', role: 'buyer', disabledAt: null,
               isOnboarded: true, fullName: 'X', buyerRole: null };
    },
    async createSession() {},
  });

  const session = await service.verifyMsg91AndCreateSession({
    accessToken: 'valid-token',
    rememberMe: false,
  });

  assert.equal(session.response.user.id, 'u1');
  assert.equal(
    await service.verifyFreshOtp({ accessToken: 'valid-token' }, { ownPhone: '+919845012345' }),
    '+919845012345',
  );
});

test('signing in successfully clears the counter', async () => {
  let cleared = '';
  const { service } = buildService({
    async findOrCreateVerifiedUser() {
      return { id: 'u1', phone: '+919845012345', role: 'buyer', disabledAt: null,
               isOnboarded: true, fullName: 'X', buyerRole: null };
    },
    async createSession() {},
    async clearOtpAttempts(phone: string) {
      cleared = phone;
    },
  });

  await service.verifyMsg91AndCreateSession({ accessToken: 'valid', rememberMe: false });

  assert.equal(cleared, '+919845012345', 'a proven number starts clean');
});
