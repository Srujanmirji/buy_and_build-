import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError, UpstreamServiceError } from '../../platform/http/app-error.js';
import { IdentityRepository, type IdentityUser } from './identity.repository.js';
import { createIdentityRouter } from './identity.routes.js';
import { IdentityService } from './identity.service.js';
import { verifyMsg91AccessToken } from './msg91.client.js';

const silentLogger = pino({ level: 'silent' });

const user: IdentityUser = {
  buyerRole: null,
  disabledAt: null,
  fullName: null,
  id: '11111111-1111-1111-1111-111111111111',
  isOnboarded: false,
  pincode: null,
  phone: '+919845012345',
  role: 'buyer',
};

test('MSG91 access-token verification returns the verified E.164 phone', async () => {
  const phone = await verifyMsg91AccessToken(
    'widget-access-token',
    'server-auth-key',
    async (input, init) => {
      assert.equal(input, 'https://api.msg91.com/api/v5/widget/verifyAccessToken');
      assert.equal(init?.method, 'POST');
      assert.equal(new Headers(init?.headers).get('authkey'), 'server-auth-key');
      assert.deepEqual(JSON.parse(String(init?.body)), { 'access-token': 'widget-access-token' });

      return new Response(JSON.stringify({ type: 'success', message: '919845012345' }), {
        status: 200,
      });
    },
  );

  assert.equal(phone, '+919845012345');
});

test('MSG91 rejects invalid tokens and unusable success responses', async () => {
  await assert.rejects(
    verifyMsg91AccessToken(
      'invalid-token',
      'server-auth-key',
      async () => new Response(JSON.stringify({ type: 'error', message: 'invalid token' })),
    ),
    (error: unknown) =>
      error instanceof UnauthorizedError && error.code === 'OTP_VERIFICATION_INVALID',
  );

  await assert.rejects(
    verifyMsg91AccessToken(
      'bad-identifier-token',
      'server-auth-key',
      async () => new Response(JSON.stringify({ type: 'success', message: 'not-a-phone' })),
    ),
    (error: unknown) =>
      error instanceof UpstreamServiceError && error.code === 'OTP_PROVIDER_UNAVAILABLE',
  );
});

test('identity service stores only a hash of the opaque session token', async () => {
  let storedSession: Parameters<IdentityRepository['createSession']>[0] | undefined;
  const repository = {
    async createSession(input: Parameters<IdentityRepository['createSession']>[0]) {
      storedSession = input;
    },
    async findOtpLock() {
      return null;
    },
    async clearOtpAttempts() {},
    async findOrCreateVerifiedUser(phone: string) {
      assert.equal(phone, user.phone);
      return user;
    },
    async findUserBySessionToken() {
      return null;
    },
    async completeOnboarding() {
      throw new Error('not used in this test');
    },
    async getProfile() {
      throw new Error('not used in this test');
    },
    async getVerification() {
      throw new Error('not used in this test');
    },
    async logout() {
      throw new Error('not used in this test');
    },
    async logoutOthers() {
      throw new Error('not used in this test');
    },
    async requestOtp() {
      throw new Error('not used in this test');
    },
    async sendOtp(): Promise<never> {
      throw new Error('not used in this test');
    },
    async updateProfile() {
      throw new Error('not used in this test');
    },
  } as unknown as IdentityRepository;
  const service = new IdentityService(repository, async () => user.phone);

  const result = await service.verifyMsg91AndCreateSession({
    accessToken: 'verified-widget-token',
    rememberMe: false,
  });

  assert(storedSession);
  assert.equal(storedSession.userId, user.id);
  assert.equal(storedSession.tokenHash.length, 32);
  assert.deepEqual(
    storedSession.tokenHash,
    createHash('sha256').update(result.sessionToken).digest(),
  );
  assert.equal(result.response.onboardingRequired, true);
  assert.equal(result.response.user.phone, user.phone);
});

test('verification route sets a secure opaque session cookie', async () => {
  const identityRouter = createIdentityRouter({
    async completeOnboarding() {
      throw new Error('not used in this test');
    },
    async getProfile() {
      throw new Error('not used in this test');
    },
    async getVerification() {
      throw new Error('not used in this test');
    },
    async logout() {
      throw new Error('not used in this test');
    },
    async logoutOthers() {
      throw new Error('not used in this test');
    },
    async requestOtp() {
      throw new Error('not used in this test');
    },
    async sendOtp(): Promise<never> {
      throw new Error('not used in this test');
    },
    async updateProfile() {
      throw new Error('not used in this test');
    },
    async verifyMsg91AndCreateSession(input) {
      assert.equal(input.accessToken, 'verified-widget-token');
      assert.equal(input.rememberMe, false);

      return {
        expiresAt: new Date(Date.now() + 86_400_000),
        response: {
          onboardingRequired: true,
          user: {
            id: user.id,
            phone: user.phone,
            fullName: null,
            role: 'buyer',
            isOnboarded: false,
            pincode: null,
          },
        },
        sessionToken: 'opaque-session-token',
      };
    },
  });
  const server = createApp(silentLogger, identityRouter).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/v1/auth/msg91/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken: 'verified-widget-token', rememberMe: false }),
    });
    const cookie = response.headers.get('set-cookie') ?? '';

    assert.equal(response.status, 200);
    // The name and the Secure flag follow the environment — see
    // session-cookie.ts, and the production contract is asserted separately.
    // Tests run outside production, so this is the development shape.
    assert.match(cookie, /^bnb_session=opaque-session-token;/);
    assert.match(cookie, /HttpOnly/);
    assert.doesNotMatch(cookie, /Secure/);
    assert.match(cookie, /SameSite=Lax/);
    assert.doesNotMatch(cookie, /Expires=|Max-Age=/);
    assert.equal(
      ((await response.json()) as { onboardingRequired: boolean }).onboardingRequired,
      true,
    );
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('verification route rejects invalid and malformed request bodies', async () => {
  const identityRouter = createIdentityRouter({
    async completeOnboarding() {
      throw new Error('service should not be called');
    },
    async getProfile() {
      throw new Error('service should not be called');
    },
    async getVerification() {
      throw new Error('service should not be called');
    },
    async logout() {
      throw new Error('service should not be called');
    },
    async logoutOthers() {
      throw new Error('service should not be called');
    },
    async requestOtp() {
      throw new Error('service should not be called');
    },
    async sendOtp(): Promise<never> {
      throw new Error('not used in this test');
    },
    async updateProfile() {
      throw new Error('service should not be called');
    },
    async verifyMsg91AndCreateSession() {
      throw new Error('service should not be called');
    },
  });
  const server = createApp(silentLogger, identityRouter).listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const url = `http://127.0.0.1:${address.port}/v1/auth/msg91/verify`;

    const invalid = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken: '' }),
    });
    const malformed = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });

    assert.equal(invalid.status, 400);
    assert.equal(malformed.status, 400);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

/**
 * Profile editing. The interesting cases are all about what a user may NOT
 * change about themselves.
 */
function buildProfileService(overrides: Record<string, unknown> = {}) {
  const seen: { patch?: unknown; userId?: string } = {};
  const stored = {
    id: 'user-1',
    phone: '+919845012345',
    fullName: 'Srujan',
    email: 'srujan@example.com',
    role: 'buyer' as const,
    buyerRole: null,
    city: 'Hubballi',
    pincode: '580030',
    gstin: null,
    deliverySpeed: 'standard' as const,
    interestedCategories: [] as string[],
    whatsappNotifications: true,
    isOnboarded: true,
  };

  const repository = {
    async findUserBySessionToken() {
      return { id: 'user-1', role: 'buyer', disabledAt: null, isOnboarded: true,
               phone: '+919845012345', fullName: 'Srujan', buyerRole: null,
               pincode: '580030' };
    },
    async findProfile() {
      return stored;
    },
    async updateProfile(userId: string, patch: Record<string, unknown>) {
      seen.userId = userId;
      seen.patch = patch;
      return { ...stored, ...patch };
    },
    ...overrides,
  } as unknown as IdentityRepository;

  return { service: new IdentityService(repository, async () => '+919845012345'), seen };
}

test('a user can change their own profile details', async () => {
  const { service, seen } = buildProfileService();

  const updated = await service.updateProfile('token', { fullName: 'Srujan Mirji', city: 'Hubballi' });

  assert.equal(updated.fullName, 'Srujan Mirji');
  assert.equal(seen.userId, 'user-1');
});

test('the user id comes from the session, never from the request', async () => {
  // The failure this guards: a body naming someone else's id editing their
  // account.
  const { service, seen } = buildProfileService();

  await service.updateProfile('token', { fullName: 'Attacker', id: 'someone-else' } as never);

  assert.equal(seen.userId, 'user-1', 'must use the session user, not the body');
});

test('the profile cannot be used to change phone, role or onboarding status', async () => {
  // Phone is the verified identity the session was issued against; role decides
  // who can reach the admin endpoints. Neither belongs in a profile form.
  const { service, seen } = buildProfileService();

  await service.updateProfile('token', {
    fullName: 'Srujan',
    phone: '+919999999999',
    role: 'admin',
    isOnboarded: false,
    pincode: null,
  } as never);

  const patch = seen.patch as Record<string, unknown>;
  assert.equal('phone' in patch, false, 'phone must not be writable here');
  assert.equal('role' in patch, false, 'a user must not be able to promote themselves');
  assert.equal('isOnboarded' in patch, false);
});

test('a duplicate email is reported as a conflict, not a crash', async () => {
  // As Drizzle hands it over: the driver's error is only the cause.
  const refusal = new Error('Failed query: update "identity"."users"', {
    cause: Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
      constraint: 'users_email_unique',
    }),
  });
  const returning = () => Promise.reject(refusal);
  const database = { update: () => ({ set: () => ({ where: () => ({ returning }) }) }) };
  const repository = new IdentityRepository(database as never);
  const { service } = buildProfileService({
    updateProfile: repository.updateProfile.bind(repository),
  });

  await assert.rejects(() => service.updateProfile('token', { email: 'taken@example.com' }), {
    statusCode: 409,
    code: 'EMAIL_TAKEN',
  });
});

test('reading a profile requires a session', async () => {
  const { service } = buildProfileService({
    async findUserBySessionToken() {
      return null;
    },
  });

  await assert.rejects(() => service.getProfile('bad-token'), /session has expired/i);
});

test('logging out revokes the session token itself, not just the cookie', async () => {
  // The failure this guards: clearing the cookie while the token stays valid,
  // so anyone who captured it is still signed in.
  const revoked: Buffer[] = [];
  const repository = {
    async revokeSession(tokenHash: Buffer) {
      revoked.push(tokenHash);
    },
  } as unknown as IdentityRepository;

  await new IdentityService(repository, async () => '+919845012345').logout('a-real-token');

  assert.equal(revoked.length, 1);
  assert.deepEqual(
    revoked[0],
    createHash('sha256').update('a-real-token').digest(),
    'the stored hash is revoked, never the raw token',
  );
});

test('logging out without a session is silent rather than an error', async () => {
  // Signing out must never fail in a way that leaves someone apparently signed
  // in, and must not confirm whether a token was live.
  let called = false;
  const repository = {
    async revokeSession() {
      called = true;
    },
  } as unknown as IdentityRepository;

  await new IdentityService(repository, async () => '+91').logout(undefined);

  assert.equal(called, false);
});

test('the session cookie is Secure and __Host- prefixed in production', async () => {
  // Not a style preference: the __Host- prefix is a browser-enforced promise
  // that a subdomain cannot overwrite the session cookie.
  const original = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const production = await import(`./session-cookie.js?production=${Date.now()}`);
  process.env.NODE_ENV = original;

  assert.equal(production.SESSION_COOKIE, '__Host-bnb_session');
  assert.equal(production.SESSION_COOKIE_OPTIONS.secure, true);
  assert.equal(production.SESSION_COOKIE_OPTIONS.httpOnly, true);
});

test('production reads only the __Host- cookie, so a subdomain cannot plant a session', async () => {
  // An unprefixed bnb_session can be set with Domain= from a sibling subdomain;
  // read in production, it would sign the visitor in as whoever planted it.
  const original = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const production = await import(`./session-cookie.js?production-read=${Date.now()}`);
  process.env.NODE_ENV = original;

  assert.equal(production.readSessionCookie('__Host-bnb_session=abc'), 'abc');
  assert.equal(production.readSessionCookie('bnb_session=planted'), undefined);
  assert.equal(production.readSessionCookie('bnb_session=planted; __Host-bnb_session=mine'), 'mine');
});

test('in development a cookie set under either name is still read', async () => {
  // Dev sets the unprefixed name; a __Host- one left from elsewhere is still honoured.
  const { readSessionCookie } = await import('./session-cookie.js');

  assert.equal(readSessionCookie('__Host-bnb_session=abc'), 'abc');
  assert.equal(readSessionCookie('bnb_session=abc'), 'abc');
  assert.equal(readSessionCookie('other=1; bnb_session=abc; more=2'), 'abc');
  assert.equal(readSessionCookie('unrelated=abc'), undefined);
  assert.equal(readSessionCookie(undefined), undefined);
});

test('a stale cookie from the other environment cannot shadow the current one', async () => {
  // Found live: the browser held both names, the reader took whichever came
  // first, and a dead __Host- cookie beat a freshly issued one — sign-in
  // returned 200 and the next request was SESSION_INVALID.
  const { readSessionCookie } = await import('./session-cookie.js');

  assert.equal(readSessionCookie('__Host-bnb_session=stale; bnb_session=fresh'), 'fresh');
  assert.equal(readSessionCookie('bnb_session=fresh; __Host-bnb_session=stale'), 'fresh');
  // With only the other name present it is still honoured, so a deploy does
  // not sign anyone out.
  assert.equal(readSessionCookie('__Host-bnb_session=only'), 'only');
});

test('verification reads only whether a check passed, and cannot be started yet', async () => {
  const { service } = buildProfileService({
    async findVerification(userId: string) {
      assert.equal(userId, 'user-1');
      return { verifiedAt: new Date('2026-11-01T10:00:00Z') };
    },
  });

  assert.deepEqual(await service.getVerification('a-real-token'), {
    isVerified: true,
    verifiedAt: '2026-11-01T10:00:00.000Z',
    canStart: false,
  });
});

test('no passed check means not verified', async () => {
  const { service } = buildProfileService({ async findVerification() { return null; } });

  assert.equal((await service.getVerification('a-real-token')).isVerified, false);
});
