/** The rules of Change your number, apart from React: what each refusal says and what it ends. */
import { signInErrorMessage } from '../auth/signIn.ts';

const WORDS: Record<string, string> = {
  PHONE_IN_USE:
    'That number already has an account. Sign in with it instead, or use another number.',
  PHONE_CHANGE_NOT_ALLOWED: 'This account’s number can only be changed by our team.',
  PHONE_CHANGE_LIMIT:
    'You have changed your number too many times recently. Try again later, or contact support.',
  PHONE_UNCHANGED: 'That is already your number. Enter a different one.',
};

/** Refusals about the number or the account. Another code could not help. */
const ENDS_CODE_STEP = [...Object.keys(WORDS), 'PHONE_CHANGE_CONFLICT', 'ACCOUNT_BLOCKED'];

// Read by shape: node tests cannot load ApiError.
const codeOf = (cause: unknown): string => String((cause as { code?: unknown } | null)?.code ?? '');

export const phoneChangeMessage = (cause: unknown): string =>
  WORDS[codeOf(cause)] ?? signInErrorMessage(cause);

export const asksForSupport = (message: string): boolean =>
  message === WORDS.PHONE_CHANGE_NOT_ALLOWED || message === WORDS.PHONE_CHANGE_LIMIT;

export const endsCodeStep = (cause: unknown): boolean => ENDS_CODE_STEP.includes(codeOf(cause));

/** A change whose reply never arrived may have gone through; then the next try says nothing would change. */
export const wasChangedAnyway = (cause: unknown, isReplyLost: boolean): boolean =>
  isReplyLost && codeOf(cause) === 'PHONE_UNCHANGED';
