import { indianMobileOrRefuse } from './identity.service.js';

/** The one number, and its fixed code, that app store reviewers sign in with. */
export interface ReviewerLogin {
  phone: string;
  code: string;
}

/**
 * Reads REVIEW_LOGIN_PHONE and REVIEW_LOGIN_CODE. Null when neither is set.
 *
 * Anything half-set or weak throws, so the server refuses to start rather than
 * running with a guessable way in. No message repeats either value.
 */
export function reviewerLoginFromEnv(
  env: Record<string, string | undefined>,
): ReviewerLogin | null {
  const rawPhone = env.REVIEW_LOGIN_PHONE?.trim();
  const code = env.REVIEW_LOGIN_CODE?.trim();
  if (!rawPhone && !code) return null;
  if (!rawPhone || !code) {
    throw new Error('REVIEW_LOGIN_PHONE and REVIEW_LOGIN_CODE must be set together, or not at all');
  }

  let phone: string;
  try {
    phone = indianMobileOrRefuse(rawPhone);
  } catch {
    throw new Error('REVIEW_LOGIN_PHONE must be a 10-digit Indian mobile number');
  }

  const isWeak =
    /^(\d)\1*$/.test(code) || '0123456789'.includes(code) || '9876543210'.includes(code);
  if (!/^[0-9]{6}$/.test(code) || isWeak) {
    throw new Error(
      'REVIEW_LOGIN_CODE must be 6 random digits: not one digit repeated, and not digits counting up or down',
    );
  }

  return { phone, code };
}
