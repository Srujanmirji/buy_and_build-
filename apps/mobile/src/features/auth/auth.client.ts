import { zRequestOtpResponse, zSessionResponse } from '@buybuild/contracts/schemas';
import type { RequestOtpResponse, SessionResponse } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/**
 * Signing in from the app.
 *
 * The website's MSG91 widget is a browser SDK and cannot run here, so the
 * server sends the code instead and this posts the number and the code back.
 * See docs/architecture/DECISIONS.md — both paths end at the same verified phone.
 */
export function sendOtp(phone: string): Promise<RequestOtpResponse> {
  return apiRequest('/v1/auth/otp/send', parsedWith(zRequestOtpResponse), {
    method: 'POST',
    body: { phone },
    anonymous: true,
    fallbackError: 'Could not send a code just now.',
  });
}

/**
 * Exchanges the code for a session.
 *
 * `client: 'native'` is what makes the server return the token in the body
 * rather than setting a cookie the app cannot dependably keep. The token goes
 * straight into the Keychain — see lib/session.ts.
 */
export function verifyOtp(phone: string, code: string): Promise<SessionResponse> {
  return apiRequest('/v1/auth/msg91/verify', parsedWith(zSessionResponse), {
    method: 'POST',
    body: { phone, code, client: 'native', rememberMe: true },
    anonymous: true,
    fallbackError: 'Could not sign you in just now.',
  });
}

/**
 * Signs in without an SMS, in development only.
 *
 * Real sending needs a DLT-approved template the client's registration has not
 * produced yet, so without this there is no way to work on anything behind
 * sign-in. It mirrors the website's /dev-login, which is gated the same way.
 *
 * `__DEV__` is compile-time false in a release build, so this whole function
 * and its call site are stripped from anything that ships.
 */
export function signInAsDeveloper(phone: string): Promise<SessionResponse> {
  if (!__DEV__) throw new Error('Developer sign-in is not available.');

  return apiRequest('/v1/auth/msg91/verify', parsedWith(zSessionResponse), {
    method: 'POST',
    body: { accessToken: `dev:${phone}`, client: 'native', rememberMe: true },
    anonymous: true,
    fallbackError: 'The developer bypass is not enabled on this server.',
  });
}
