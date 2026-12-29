import { zShortlist } from '@buybuild/contracts/schemas';
import type { Shortlist } from '@buybuild/contracts/types';
import { problemFrom } from './problem';
import { apiFetch } from './api-origin';

const BASE = '/v1/listings/shortlist';

/** The signed-in buyer's saved listings, newest first. */
export async function fetchShortlist(): Promise<Shortlist> {
  const response = await apiFetch(BASE, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your saved properties.');

  const parsed = zShortlist.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveListing(listingCode: string): Promise<void> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(listingCode)}`, {
    method: 'PUT',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save this property.');
}

export async function unsaveListing(listingCode: string): Promise<void> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(listingCode)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not remove this property.');
}
