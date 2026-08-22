import { zContactRevealSummary, zProblem, zRevealedContact } from '@buybuild/contracts/schemas';
import type { ContactRevealSummary, RevealedContact } from '@buybuild/contracts/types';

/**
 * Contact reveal, which every listing and provider card has offered since the
 * beginning with nothing behind it.
 *
 * The homepage answered by inventing "+91 98450 99887" and showing it as a
 * verified owner's number; everywhere else the button did nothing.
 */
async function problemFrom(response: Response, fallback: string): Promise<Error> {
  const parsed = zProblem.safeParse(await response.json().catch(() => null));
  return new Error(parsed.success ? (parsed.data.detail ?? parsed.data.title) : fallback);
}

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
