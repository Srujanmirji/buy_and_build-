/**
 * The decisions on the sign-in screen (21), kept apart from React so they can
 * be checked without a phone: which number is plausible, what to say when the
 * server refuses, and when Resend may be pressed again.
 */
import { OFFLINE_MESSAGE, TIMEOUT_MESSAGE } from '../../lib/network.ts';

/** Ten digits, as they are written in India. The +91 is added on send. */
export function isPlausiblePhone(digits: string): boolean {
  return /^[6-9][0-9]{9}$/.test(digits);
}

/** The number as the design writes it, "98450 12345". The space comes with the sixth digit, so deleting never stops on it. */
export function groupMobile(digits: string): string {
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

/**
 * How long Resend stays off after a code is sent.
 *
 * The server allows three codes per number before it locks the number, so a
 * thumb that taps Resend twice while the first SMS is still on its way would
 * burn the allowance for nothing. Thirty seconds covers a slow SMS.
 */
export const RESEND_COOLDOWN_SECONDS = 30;

/** Whole seconds until Resend comes back, never negative. */
export function resendSecondsLeft(sentAtMs: number, nowMs: number): number {
  const elapsed = Math.floor((nowMs - sentAtMs) / 1000);
  return Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed);
}

export const CODE_LENGTH = 6;

/** The code in what the field now holds. A second whole code filled in after the first replaces it. */
export function codeFrom(text: string): string {
  const digits = text.replace(/\D/g, '');
  return digits.length >= 2 * CODE_LENGTH ? digits.slice(-CODE_LENGTH) : digits.slice(0, CODE_LENGTH);
}

/** Nobody gets a text and types its six digits faster than this. */
const EARLY_CODE_MS = 5000;

export const EARLY_CODE_NOTE = 'Check our newest text first, then tap Sign in.';

/**
 * Whether a full code came too soon after asking to be sent without a look.
 *
 * The phone can offer the code from an older text while the new one is still on
 * its way. Sending that by itself is refused, and counts as a wrong try.
 */
export function isEarlyCode(sentAtMs: number, nowMs: number): boolean {
  return nowMs - sentAtMs < EARLY_CODE_MS;
}

/**
 * A locked number, in words. The server sends seconds; a person needs minutes,
 * rounded up so "Try again in 1 minute" is never a lie.
 */
export function lockedMessage(retryAfterSeconds: number): string {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  if (minutes <= 0) return 'Too many tries. Try again later.';
  return `Too many tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
}

export function sentNotice(phone: string, remaining: number): string {
  if (remaining <= 0) return `Code sent to ${phone}.`;
  return `Code sent to ${phone}. ${remaining} ${remaining === 1 ? 'code' : 'codes'} left before a pause.`;
}

/**
 * A failure with an HTTP status came from the server; anything else never got
 * there. React Native's fetch rejects with a bare TypeError ("Network request
 * failed") when there is no connection, which means nothing to a person.
 */
export function isNetworkFailure(cause: unknown): boolean {
  return !(cause instanceof Error && typeof (cause as { status?: unknown }).status === 'number');
}

/**
 * What to show when sending or checking a code fails.
 *
 * The server already words its refusals for people (RFC 9457 `detail`): "That
 * code is wrong or has expired", "Too many sign-in attempts…". Those are shown
 * as they come, and `apiRequest` supplies a fallback when the body is not a
 * problem document. Only a request that never reached the server is worded here.
 */
export function signInErrorMessage(cause: unknown): string {
  if (cause instanceof Error && cause.message === TIMEOUT_MESSAGE) return TIMEOUT_MESSAGE;
  // fetch and `reachServer` reject with a TypeError. A plain Error without a status
  // happened on this phone, such as a sign-in that could not be stored.
  if (!(cause instanceof Error) || cause instanceof TypeError) return OFFLINE_MESSAGE;
  return cause.message || 'Something went wrong. Try again.';
}

/** What Sign in says without six new digits. `refused` is the code still shown in red. */
export function shortCodeMessage(code: string, refused: string): string {
  return code === '' && refused !== ''
    ? 'That code did not work. Type it again or ask for a new one.'
    : 'Enter the 6-digit code.';
}
