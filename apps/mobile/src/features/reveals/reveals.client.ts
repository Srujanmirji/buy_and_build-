import {
  zContactRevealSummary,
  zEnquirySent,
  zReceivedContactReveals,
  zReceivedRevealCounts,
  zRevealedContact,
} from '@buybuild/contracts/schemas';
import type {
  ContactRevealSummary,
  EnquiryRequest,
  EnquirySent,
  ReceivedContactReveals,
  ReceivedRevealCounts,
  RevealedContact,
  SetLeadStatusRequest,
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

/** How many asked on each listing and business, all in one response (no request per row). */
export function fetchReceivedRevealCounts(): Promise<ReceivedRevealCounts> {
  return apiRequest('/v1/contact-reveals/received/counts', parsedWith(zReceivedRevealCounts), {
    fallbackError: 'Could not load how many people asked.',
  });
}

/** The owner's own status and note on a lead. The buyer never sees either. 204, no body. */
export function setLeadStatus(revealId: string, request: SetLeadStatusRequest): Promise<void> {
  return apiRequest(`/v1/contact-reveals/received/${encodeURIComponent(revealId)}`, () => undefined, {
    method: 'PATCH',
    body: request,
    fallbackError: 'Could not save this lead.',
  });
}

/** A written message: the builder or owner gets the buyer's name and number, and the buyer gets nothing of theirs. */
export function sendEnquiry({
  subjectType,
  subjectCode,
  message,
}: EnquiryRequest): Promise<EnquirySent> {
  return apiRequest('/v1/contact-reveals/enquiries', parsedWith(zEnquirySent), {
    method: 'POST',
    body: { subjectType, subjectCode, message },
    fallbackError: 'Could not send your message.',
  });
}
