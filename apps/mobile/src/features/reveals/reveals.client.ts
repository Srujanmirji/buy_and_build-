import {
  zContactRevealSummary,
  zReceivedContactReveals,
  zRevealedContact,
} from '@buybuild/contracts/schemas';
import type {
  ContactRevealSummary,
  ReceivedContactReveals,
  RevealedContact,
} from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';
import type { SubjectType } from './contactState';

/** This month's allowance, and what this account has already revealed. */
export function fetchContactReveals(): Promise<ContactRevealSummary> {
  return apiRequest('/v1/contact-reveals', parsedWith(zContactRevealSummary), {
    fallbackError: 'Could not check your reveals.',
  });
}

/**
 * Asks for one number. The only request in the app whose response can carry
 * an owner's phone — the public listing and directory endpoints never do.
 * The server counts it against the month, or gives it back free if this
 * account has had it before.
 */
export function revealContact(subjectType: SubjectType, subjectCode: string): Promise<RevealedContact> {
  return apiRequest('/v1/contact-reveals', parsedWith(zRevealedContact), {
    method: 'POST',
    body: { subjectType, subjectCode },
    fallbackError: 'Could not show that number.',
  });
}

/** Who asked for this account's number, with theirs: they agreed to share it. */
export function fetchReceivedReveals(): Promise<ReceivedContactReveals> {
  return apiRequest('/v1/contact-reveals/received', parsedWith(zReceivedContactReveals), {
    fallbackError: 'Could not load who asked for your number.',
  });
}
