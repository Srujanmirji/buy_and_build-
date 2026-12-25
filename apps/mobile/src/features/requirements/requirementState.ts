import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { postedOn } from './requirementDisplay.ts';
import { MAX_OPEN_REQUIREMENTS } from './requirementForm.ts';

/** What a failed request carries: ApiError's shape, without importing it (and the native modules behind it). */
export interface Failure {
  status: number;
  code?: string;
  message: string;
}

export const MESSAGE_MAX = 1000;
export const LISTING_CODE_MAX = 40;
export const REPLY_MAX = 500;

/** Codes that mean the list on screen is out of date, not that the text is wrong. */
const STALE_CODES = ['ALREADY_RESPONDED', 'REQUIREMENT_NOT_FOUND', 'ALREADY_ANSWERED', 'RESPONSE_NOT_FOUND'];

/** In the app's own words where the code says exactly what is wrong; the server's sentence otherwise. */
const WORDS: Record<string, string> = {
  TOO_MANY_REQUIREMENTS: `You already have ${MAX_OPEN_REQUIREMENTS} open requirements. Close or delete one, then try again.`,
  REQUIREMENT_REMOVED: 'Our team removed this requirement, so it cannot be changed.',
  REQUIREMENT_NOT_FOUND: 'This requirement is no longer there.',
  ALREADY_RESPONDED: 'You have already responded to this requirement.',
  ALREADY_ANSWERED: 'You have already answered this response.',
  RESPONSE_NOT_FOUND: 'That response is no longer there.',
  OWN_REQUIREMENT: 'This is your own requirement. You cannot respond to it.',
  LISTING_NOT_YOURS: 'That listing is not one of your live listings. Check the code, or leave it out.',
  SHARED_NUMBERS_DAILY_LIMIT:
    'You have reached today’s limit on buyers’ phone numbers. Nothing was sent. Try again tomorrow.',
  REQUIREMENTS_FOR_SELLERS: 'Buyer requirements open once you have an approved agent or builder account, or a live listing a moderator has checked.',
};

/** The sentence to show for a failed request. */
export function failureMessage(failure: Failure, fallback: string): string {
  if (failure.code !== undefined && WORDS[failure.code] !== undefined) return WORDS[failure.code] as string;
  if (failure.status === 401) return 'Sign in again to continue.';
  if (failure.status === 429) return 'Too many tries. Wait a little, then try again.';
  return failure.message.trim() ? failure.message : fallback;
}

export function isStale(failure: Failure): boolean {
  return failure.code !== undefined && STALE_CODES.includes(failure.code);
}

/** The board answers 403 REQUIREMENTS_FOR_SELLERS to anyone it is not open to: a state to explain, not an error. */
export type BoardFailure = { kind: 'ineligible' } | { kind: 'failed'; message: string };

export function boardFailure(failure: Failure): BoardFailure {
  if (failure.code === 'REQUIREMENTS_FOR_SELLERS') return { kind: 'ineligible' };
  return { kind: 'failed', message: failureMessage(failure, 'Could not load requirements.') };
}

/** What a person needs for the board to open, in the words of the API's own rule. */
export const INELIGIBLE_STEPS = [
  'Get an agent or builder application approved',
  'Have a property listing published and checked by a moderator',
] as const;

export function openCount(requirements: readonly Pick<MyBuyerRequirement, 'status'>[]): number {
  return requirements.filter((requirement) => requirement.status === 'open').length;
}

/** Posting and reopening both add an open requirement, so both stop at the cap. The API checks it again. */
export function canOpenAnother(requirements: readonly Pick<MyBuyerRequirement, 'status'>[]): boolean {
  return openCount(requirements) < MAX_OPEN_REQUIREMENTS;
}

export const CAP_MESSAGE = `You can keep ${MAX_OPEN_REQUIREMENTS} requirements open at a time. Close or delete one first.`;

export interface RequirementActions {
  canChange: boolean;
  /** Close an open one, reopen a closed one, nothing for a removed one. */
  toggle: { label: 'Close' | 'Reopen'; next: 'closed' | 'open' } | null;
  canDelete: boolean;
}

export function requirementActions(status: MyBuyerRequirement['status']): RequirementActions {
  if (status === 'removed') return { canChange: false, toggle: null, canDelete: true };
  return {
    canChange: true,
    toggle: status === 'open' ? { label: 'Close', next: 'closed' } : { label: 'Reopen', next: 'open' },
    canDelete: true,
  };
}

export const STATUS_WORDS = { open: 'Open', closed: 'Closed', removed: 'Removed by our team' } as const;

export function responseCountText(count: number): string {
  return count === 1 ? '1 response' : `${count} responses`;
}

export function contactLine(preference: MyBuyerRequirement['contactPreference']): string {
  return preference === 'share_phone' ? 'Your number is shared with responders' : 'Your number is private';
}

/** What the responses list tells the buyer about reaching responders. Responders' numbers are never returned. */
export function responsesNote(preference: MyBuyerRequirement['contactPreference']): string {
  return preference === 'share_phone'
    ? 'Each person who responded was given your number and can call you. Answer them to send a message.'
    : 'Your number is private. Answer someone to give them your number, or open the listing they quote.';
}

/** Said before the send button: who gets what. `responderName` is null for someone who gave none. */
export function shareLine(responderName: string | null, hasOwnName: boolean): string {
  const what = hasOwnName ? 'your name and number' : 'your number';
  return responderName ? `${responderName} gets ${what}` : `They get ${what}`;
}

export function youAnswered(repliedAt: string, now = new Date()): string {
  const day = postedOn(repliedAt, now);
  return day === 'today' ? 'You answered today' : `You answered on ${day}`;
}

/** The text of a response, or what is wrong with it. The API strips contact details from the message itself. */
export function respondProblem(message: string, listingCode: string): { message?: string; listingCode?: string } {
  const problems: { message?: string; listingCode?: string } = {};
  const text = message.trim();
  if (!text) problems.message = 'Write a message for the buyer.';
  else if (text.length > MESSAGE_MAX) problems.message = `Keep the message under ${MESSAGE_MAX} characters.`;
  if (listingCode.trim().length > LISTING_CODE_MAX) problems.listingCode = 'That listing code is too long.';
  return problems;
}

/**
 * What follows "You responded." on a requirement the lister answered. A number
 * is mentioned only if the API returned one; right after sending, say why not.
 */
export function answeredLine(buyerPhone: string | null, isJustSent = false): string {
  if (buyerPhone) return 'The buyer shared their number.';
  return isJustSent ? 'There is no number to show you: the buyer sees your response in the app.' : 'They see it in the app.';
}
