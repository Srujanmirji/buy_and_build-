import { UnauthorizedError } from '../../platform/http/app-error.js';

/**
 * Stand-in for MSG91 verification, for local development only.
 *
 * Testing everything downstream of the OTP — the user upsert, the session, the
 * cookie — should not require a real SMS. Sending one per attempt burns credits,
 * depends on someone holding the right handset, and trips MSG91's per-IP
 * throttle within a few retries, which then blocks the machine for as long as
 * the token's block duration.
 *
 * The access token is read as the phone number itself: pass `dev:+919845012345`
 * and the flow proceeds as though MSG91 had verified that number.
 *
 * Wiring this in is guarded twice in server.ts — an explicit AUTH_DEV_BYPASS=1
 * and a non-production NODE_ENV — and the server refuses to start if both are
 * ever true at once in production. It is never reachable by default.
 */
const DEV_TOKEN_PREFIX = 'dev:';

// `async` deliberately: the real MSG91 verifier signals failure by rejecting,
// and a synchronous throw here would surface differently at every call site.
export async function verifyDevAccessToken(accessToken: string): Promise<string> {
  if (!accessToken.startsWith(DEV_TOKEN_PREFIX)) {
    throw new UnauthorizedError(
      'OTP_VERIFICATION_INVALID',
      `Dev auth bypass is active: the access token must look like "${DEV_TOKEN_PREFIX}+919845012345"`,
    );
  }

  const phone = accessToken.slice(DEV_TOKEN_PREFIX.length).trim();

  // Same shape MSG91's real response is held to, so the bypass cannot let a
  // value through that the production path would have rejected.
  if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) {
    throw new UnauthorizedError(
      'OTP_VERIFICATION_INVALID',
      'Dev auth bypass expects an E.164 phone number, e.g. dev:+919845012345',
    );
  }

  return phone;
}

/** The one code the stand-in sender accepts, for any number. */
const DEV_CODE = '123456';

/**
 * Stand-in for MSG91 sending and checking a code, under the same switch as the
 * verifier above. It texts nothing. The send limits, the wrong-code count and
 * the lock are the service's own and run as usual.
 */
export const devOtpSender = {
  async send(_phone: string): Promise<void> {},
  async verify(phone: string, code: string): Promise<string> {
    if (code !== DEV_CODE) {
      throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.');
    }
    return phone;
  },
};
