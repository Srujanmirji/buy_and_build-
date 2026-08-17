import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../src/app.js';
import { UnauthorizedError, UpstreamServiceError } from '../../src/http/app-error.js';
import type { IdentityRepository, IdentityUser } from './identity.repository.js';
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
    assert.match(cookie, /^__Host-bnb_session=opaque-session-token;/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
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
