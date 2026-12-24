import type { ContactRevealSummary, ReceivedContactReveal } from '@buybuild/contracts/types';

export type SubjectType = 'listing' | 'provider';

/**
 * What the contact panel can show before anybody has asked for a number.
 *
 * None of these carry a phone number, and the type makes sure of it — the
 * project's contact-gating rule is that a locked number is absent, not hidden.
 * The number exists in exactly one place in the app: the response to a reveal,
 * held by the panel after the person asked for it.
 */
export type ContactState =
  | { kind: 'signed_out' }
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'can_reveal'; remaining: number; quota: number; isFree: boolean }
  | { kind: 'quota_reached'; quota: number; resetsAt?: string };

/**
 * Which of those applies, from who is signed in and their allowance.
 *
 * Re-opening a number already revealed is free on the server, so it is free
 * here too — even with no reveals left. Saying "you have none left" about a
 * number the person already has would be untrue.
 *
 * This only decides what to offer. The server decides what to give.
 */
export function contactState(input: {
  isSignedIn: boolean;
  summary: ContactRevealSummary | undefined;
  hasError: boolean;
  subjectType: SubjectType;
  subjectCode: string;
}): ContactState {
  if (!input.isSignedIn) return { kind: 'signed_out' };
  if (input.hasError) return { kind: 'unavailable' };
  if (input.summary === undefined) return { kind: 'loading' };

  const { monthlyQuota, revealsRemaining, items } = input.summary;
  const isFree = items.some(
    (item) => item.subjectType === input.subjectType && item.subjectCode === input.subjectCode,
  );

  if (isFree || revealsRemaining > 0) {
    return { kind: 'can_reveal', remaining: revealsRemaining, quota: monthlyQuota, isFree };
  }
  return { kind: 'quota_reached', quota: monthlyQuota, ...(input.summary.resetsAt ? { resetsAt: input.summary.resetsAt } : {}) };
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * "1 November": when a calendar-month allowance comes back, from the server's
 * date read in India time. The phone's clock is only the fallback for an API
 * that doesn't send one yet.
 */
export function allowanceResetsOn(resetsAt: string | undefined, now: Date): string {
  const month = resetsAt ? new Date(Date.parse(resetsAt) + IST_OFFSET_MS).getUTCMonth() : (now.getMonth() + 1) % 12;
  return `1 ${MONTHS[month]}`;
}

/** +919845012345 → "+91 98450 12345". Anything else is shown as it came. */
export function formatPhone(e164: string): string {
  const match = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return match ? `+91 ${match[1]} ${match[2]}` : e164;
}

/**
 * What a refused reveal says. The server's own words, except an owner who
 * asked agents not to call, which is said the same plainly on web and here.
 */
export function revealErrorMessage(error: { message: string; code?: string }): string {
  return error.code === 'OWNER_PREFERS_NO_AGENTS' ? 'This owner has asked not to be contacted by agents.' : error.message;
}

/** What a lead was about, in words: a revealed number or a written enquiry. */
export function leadSubjectLine(lead: Pick<ReceivedContactReveal, 'kind' | 'subjectName' | 'subjectCode'>): string {
  const subject = lead.subjectName || lead.subjectCode;
  return lead.kind === 'enquiry' ? `Sent an enquiry about ${subject}` : `Asked about ${subject}`;
}

/** The line under the button: what tapping costs, before it is tapped. */
export function inlineNote(state: ContactState, who: string, isRevealed: boolean): string {
  if (isRevealed) return 'You have this number. Tap to see it again.';
  switch (state.kind) {
    case 'signed_out':
      // The allowance is an admin setting only the server knows, and it says
      // nothing to someone signed out, so this names no number.
      return `Sign in to see ${who}'s number. It's free.`;
    case 'can_reveal':
      return state.isFree
        ? 'You revealed this before, so it is free.'
        : `Shows ${who}'s number. ${state.remaining} of your ${state.quota} free reveals left this month.`;
    case 'quota_reached':
      return `No free reveals left this month. They come back on ${allowanceResetsOn(state.resetsAt, new Date())}.`;
    case 'unavailable':
      return 'Couldn’t check your free reveals.';
    case 'loading':
      return '';
  }
}

/** The number as the property page shows it large, "98450 12345": +91 would push it on to a second line. */
export function formatPhoneShort(e164: string): string {
  return formatPhone(e164).replace(/^\+91 /, '');
}

/** Under "Reveal number" on a property: what is left this month, in the design's words. */
export function revealNote(state: ContactState, who: string): string {
  if (state.kind !== 'can_reveal' || state.isFree) return inlineNote(state, who, false);
  const reveals = state.remaining === 1 ? 'reveal' : 'reveals';
  return `You have ${state.remaining} free ${reveals} ${state.remaining < state.quota ? 'left ' : ''}this month`;
}

/** Under "Call Ravi M.", once the number is shown. */
export function revealedNote(revealed: { wasAlreadyRevealed: boolean; revealsRemaining: number }, who: string): string {
  if (revealed.wasAlreadyRevealed) return 'You had this number already, so no reveal was used.\nFind it again in Account.';
  const reveals = revealed.revealsRemaining === 1 ? 'reveal' : 'reveals';
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} can see your name and number.\n${revealed.revealsRemaining} free ${reveals} left this month. Find it again in Account.`;
}
