import { problemFrom } from './problem';
import {
  zContactRevealSummary,
  zReceivedContactReveals,
  zRevealedContact,
} from '@buybuild/contracts/schemas';
import type {
  ContactRevealSummary,
  ReceivedContactReveal,
  RevealedContact,
} from '@buybuild/contracts/types';

export async function revealContact(
  subjectType: 'listing' | 'provider',
  subjectCode: string,
): Promise<RevealedContact> {
  const response = await fetch('/v1/contact-reveals', {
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

export async function fetchContactReveals(): Promise<ContactRevealSummary> {
  const response = await fetch('/v1/contact-reveals', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your contact reveals.');

  const parsed = zContactRevealSummary.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Who asked for the signed-in owner's number, and theirs in return. */
export async function fetchReceivedReveals(): Promise<ReceivedContactReveal[]> {
  const response = await fetch('/v1/contact-reveals/received', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load who asked for your number.');

  const parsed = zReceivedContactReveals.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data.items;
}
