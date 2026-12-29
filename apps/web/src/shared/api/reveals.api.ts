import { problemFrom } from './problem';
import {
  zContactRevealSummary,
  zEnquirySent,
  zReceivedRevealCounts,
  zReceivedContactReveals,
  zRevealedContact,
} from '@buybuild/contracts/schemas';
import type {
  ContactRevealSummary,
  EnquirySent,
  ReceivedContactReveal,
  SetLeadStatusRequest,
  RevealedContact,
} from '@buybuild/contracts/types';
import { apiFetch } from './api-origin';

export async function revealContact(
  subjectType: 'listing' | 'provider' | 'project',
  subjectCode: string,
): Promise<RevealedContact> {
  const response = await apiFetch('/v1/contact-reveals', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subjectType, subjectCode }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not reveal this contact.');

  const parsed = zRevealedContact.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** A written enquiry to a project's builder. Free: the builder gets the buyer's name and number. */
export async function sendEnquiry(subjectCode: string, message: string): Promise<EnquirySent> {
  const response = await apiFetch('/v1/contact-reveals/enquiries', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subjectType: 'project', subjectCode, message }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not send your enquiry.');

  const parsed = zEnquirySent.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchContactReveals(): Promise<ContactRevealSummary> {
  const response = await apiFetch('/v1/contact-reveals', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your contact reveals.');

  const parsed = zContactRevealSummary.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Who asked for the signed-in owner's number, and theirs in return. */
export async function fetchReceivedReveals(): Promise<ReceivedContactReveal[]> {
  const response = await apiFetch('/v1/contact-reveals/received', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load who contacted you.');

  const parsed = zReceivedContactReveals.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data.items;
}

/** How many people asked on each of the signed-in owner's listings, by code. */
export async function fetchReceivedRevealCounts(): Promise<Record<string, number>> {
  const response = await apiFetch('/v1/contact-reveals/received/counts', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load how many people asked.');

  const parsed = zReceivedRevealCounts.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return Object.fromEntries(
    parsed.data.items.filter((item) => item.subjectType === 'listing').map((item) => [item.subjectCode, item.count]),
  );
}

/** The owner marks where they are with one lead, notes something on it, or both. */
export async function updateLead(revealId: string, change: SetLeadStatusRequest): Promise<void> {
  const response = await apiFetch(`/v1/contact-reveals/received/${encodeURIComponent(revealId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save that change.');
}
