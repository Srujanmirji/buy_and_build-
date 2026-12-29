import { problemError } from './problem';
import { cancelPendingSignOut } from '../stores/session.store';
import { zRequestOtpResponse, zSessionResponse } from '@buybuild/contracts/schemas';
import type {
  RequestOtpRequest,
  SessionResponse,
  VerifyMsg91AccessTokenRequest,
} from '@buybuild/contracts/types';

/** Past the server's own limit on its SMS provider, so its answer normally arrives first. */
const ANSWER_TIMEOUT_MS = 30_000;

async function exchange(path: string, body: object, signal: AbortSignal, fallback: string) {
  // eslint-disable-next-line no-restricted-globals -- post() below sets its own limit and words
  const response = await fetch(path, {
    body: JSON.stringify(body),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
    signal,
  }).catch(() => {
    throw new Error('Could not reach Buy N Build. Check your connection and try again.');
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);
  return json;
}

/**
 * Raced against a timer as well as aborted: an abort signal is not honoured
 * everywhere, and these calls sit in front of the sign-in buttons.
 */
async function post(path: string, body: object, fallback: string, tooSlow: string) {
  const controller = new AbortController();
  let timer: number | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = window.setTimeout(() => {
      reject(new Error(tooSlow));
      controller.abort();
    }, ANSWER_TIMEOUT_MS);
  });
  try {
    return await Promise.race([exchange(path, body, controller.signal, fallback), late]);
  } finally {
    window.clearTimeout(timer);
  }
}

function waitText(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes > 90) return `${Math.ceil(minutes / 60)} hours`;
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

/** Has the server text a code. A resend is the same request. */
export async function sendPhoneOtp(phone: string): Promise<void> {
  const body: RequestOtpRequest = { phone };
  const json = await post(
    '/v1/auth/otp/send',
    body,
    'Could not send a code just now.',
    'This is taking too long. Check your connection and try again.',
  );
  const result = zRequestOtpResponse.safeParse(json);
  if (!result.success) throw new Error('The server returned an unexpected response.');

  // "Not yet" is an answer and not an error status, so it is worded here. It
  // may not be this visitor who asked too often, so it does not say so.
  if (!result.data.allowed) {
    throw new Error(
      `We cannot send a code just now. Try again in ${waitText(result.data.retryAfterSeconds)}.`,
    );
  }
}

export async function verifyPhoneOtp(
  phone: string,
  code: string,
  rememberMe: boolean,
): Promise<SessionResponse> {
  const body: VerifyMsg91AccessTokenRequest = { phone, code, rememberMe };
  // Its answer, arriving late, would clear the cookie this is about to set.
  cancelPendingSignOut();
  const json = await post(
    '/v1/auth/msg91/verify',
    body,
    'Could not create your session. Please try again.',
    'This is taking too long. Check your connection and ask for a new code.',
  );

  const session = zSessionResponse.safeParse(json);
  if (!session.success) {
    throw new Error('The server returned an invalid session. Please try again.');
  }
  return session.data;
}
