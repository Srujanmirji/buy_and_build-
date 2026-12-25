/** The rules of Change your number, apart from React: what each refusal says and what it ends. */
import { resendSecondsLeft, signInErrorMessage } from '../auth/signIn.ts';

const WORDS: Record<string, string> = {
  PHONE_IN_USE:
    'That number already has an account. Sign in with it instead, or use another number.',
  PHONE_CHANGE_NOT_ALLOWED: 'This account’s number can only be changed by our team.',
  PHONE_CHANGE_LIMIT:
    'You have changed your number too many times recently. Try again later, or contact support.',
  PHONE_UNCHANGED: 'That is already your number. Enter a different one.',
  PHONE_NOT_CONFIRMED:
    'More than 15 minutes have passed, so we need to check the number you have now again.',
};

/** Refusals about the number or the account. Another code could not help. */
const ENDS_CODE_STEP = [
  'PHONE_IN_USE',
  'PHONE_CHANGE_NOT_ALLOWED',
  'PHONE_CHANGE_LIMIT',
  'PHONE_UNCHANGED',
  'PHONE_CHANGE_CONFLICT',
  'ACCOUNT_BLOCKED',
];

// Read by shape: node tests cannot load ApiError.
const codeOf = (cause: unknown): string => String((cause as { code?: unknown } | null)?.code ?? '');

export const phoneChangeMessage = (cause: unknown): string =>
  WORDS[codeOf(cause)] ?? signInErrorMessage(cause);

export const asksForSupport = (message: string): boolean =>
  message === WORDS.PHONE_CHANGE_NOT_ALLOWED || message === WORDS.PHONE_CHANGE_LIMIT;

export const endsCodeStep = (cause: unknown): boolean => ENDS_CODE_STEP.includes(codeOf(cause));

/** The server wants the code from the current number before anything else. */
export const needsCurrentCode = (cause: unknown): boolean => codeOf(cause) === 'PHONE_NOT_CONFIRMED';

/** Where a refused request leaves the person. */
export const stepAfterRefusal = (cause: unknown): 'current' | 'phone' | 'stay' =>
  needsCurrentCode(cause) ? 'current' : endsCodeStep(cause) ? 'phone' : 'stay';

/** No usable answer: the request may have gone through all the same. */
export function isAnswerUnknown(cause: unknown): boolean {
  const status = (cause as { status?: unknown } | null)?.status;
  return typeof status !== 'number' || status === 0 || status >= 500;
}

/** The server holds another number than the one the app shows: ask for the profile again. */
export const isNumberStale = (cause: unknown, typed: string, shown: string): boolean =>
  codeOf(cause) === 'PHONE_CHANGE_CONFLICT' ||
  (codeOf(cause) === 'PHONE_UNCHANGED' && typed !== shown);

/** The last code texted to each number, for as long as the page is open. */
export type SentCodes = Partial<Record<string, { at: number; remaining: number }>>;

/** Inside the wait between codes: open the code boxes again and send nothing. */
export function isWaitingForCode(sent: SentCodes, phone: string, now: number): boolean {
  const last = sent[phone];
  return last !== undefined && resendSecondsLeft(last.at, now) > 0;
}

/** Which number a code is being asked for: the account's own, then the new one. */
export type CodeStep = 'current' | 'new';

/** `phone` is the number the code went to, already formatted. */
export const codeStepWords = (step: CodeStep, phone: string) =>
  step === 'current'
    ? {
        count: 'Step 1 of 2',
        heading: `We sent a code to ${phone}`,
        explain: 'This is the number you have now. Enter the code to show the account is yours.',
        button: 'Continue',
      }
    : {
        count: 'Step 2 of 2',
        heading: `We sent a code to ${phone}`,
        explain: 'This is your new number. Enter the code to move your account to it.',
        button: 'Change my number',
      };
