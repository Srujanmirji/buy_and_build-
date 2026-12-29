import assert from 'node:assert/strict';
import test from 'node:test';

import { IdentityService, OTP_MAX_REQUESTS } from './identity.service.js';

/** Server-sent codes, which the website and the app sign in with. */
function buildService(options: { lockedUntil?: Date | null; requestCount?: number } = {}) {
  const sent: string[] = [];
  const checked: { phone: string; code: string }[] = [];

  const repository = {
    async recordOtpRequest() {
      return {
        lockedUntil: options.lockedUntil ?? null,
        requestCount: options.requestCount ?? 1,
      };
    },
    async findOtpLock() {
      return options.lockedUntil ?? null;
    },
    async clearOtpAttempts() {},
    async hasRecentText() {
      return true;
    },
    async findOrCreateVerifiedUser(phone: string) {
      return { id: 'user-1', phone, role: 'buyer', disabledAt: null, isOnboarded: true };
    },
    async createSession() {
      return { expiresAt: new Date('2026-12-01T00:00:00Z') };
    },
  };

  const sender = {
    async send(phone: string) {
      sent.push(phone);
    },
    async verify(phone: string, code: string) {
      checked.push({ phone, code });
      if (code !== '123456') throw new Error('That code is wrong or has expired.');
      return phone;
    },
  };

  return {
    service: new IdentityService(
      repository as never,
      async () => {
        throw new Error('the access token path must not be used here');
      },
      sender,
    ),
    sent: () => sent,
    checked: () => checked,
  };
}

test('sends a code to a number that is allowed one', async () => {
  const { service, sent } = buildService();

  const result = await service.sendOtp('9845012345');

  assert.equal(result.allowed, true);
  assert.deepEqual(sent(), ['+919845012345'], 'must send to the normalised number');
});

test('a locked number costs no SMS', async () => {
  // The gate is checked before the send, not after, so someone hammering the
  // endpoint cannot spend the client's message credit.
  const { service, sent } = buildService({
    lockedUntil: new Date(Date.now() + 30 * 60_000),
    requestCount: OTP_MAX_REQUESTS,
  });

  const result = await service.sendOtp('9845012345');

  assert.equal(result.allowed, false);
  assert.deepEqual(sent(), [], 'nothing may be sent to a locked number');
});

test('signs in with a texted code, and never sees the code itself beyond checking it', async () => {
  const { service, checked } = buildService();

  const session = await service.verifyMsg91AndCreateSession({
    phone: '9845012345',
    code: '123456',
    rememberMe: true,
  });

  assert.equal(session.response.user.phone, '+919845012345');
  assert.deepEqual(checked(), [{ phone: '+919845012345', code: '123456' }]);
});

test('a wrong code does not create a session', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.verifyMsg91AndCreateSession({ phone: '9845012345', code: '000000', rememberMe: true }),
    /wrong or has expired/i,
  );
});

test('the lock is enforced at verification too, not only at the send', async () => {
  // Nothing forces a client to call the send endpoint. Checking again where a
  // session would be issued is what makes the lock worth having.
  const { service } = buildService({ lockedUntil: new Date(Date.now() + 45 * 60_000) });

  await assert.rejects(
    () => service.verifyMsg91AndCreateSession({ phone: '9845012345', code: '123456', rememberMe: true }),
    /too many sign-in attempts/i,
  );
});

test('refuses to send when no template is configured, rather than half-working', async () => {
  // MSG91 needs a DLT-approved template to send from. Until the client's DLT
  // registration completes there is nothing to send with.
  const service = new IdentityService({} as never, async () => 'unused');

  await assert.rejects(() => service.sendOtp('9845012345'), /not available right now/i);
});

test('a number that is not an Indian mobile is refused before it is recorded or texted', async () => {
  const touched: string[] = [];
  const service = new IdentityService(
    {
      async recordOtpRequest() {
        touched.push('record');
        return { lockedUntil: null, requestCount: 1 };
      },
    } as never,
    async () => '',
    {
      async send() {
        touched.push('send');
      },
      async verify(phone: string) {
        return phone;
      },
    },
  );

  // scripts/check-sign-in.mjs relies on this to ask the live site without a text.
  await assert.rejects(service.sendOtp('0000000000'), {
    statusCode: 400,
    code: 'PHONE_NOT_SUPPORTED',
  });
  assert.deepEqual(touched, []);
});
