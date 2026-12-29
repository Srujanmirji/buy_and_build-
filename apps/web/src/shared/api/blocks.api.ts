import { zBlockedPeople, zBlockedPerson } from '@buybuild/contracts/schemas';
import type { BlockRequest, BlockedPerson } from '@buybuild/contracts/types';

import { problemFrom } from './problem';
import { apiFetch } from './api-origin';

/**
 * Blocking people (App Review 1.2). A block is named by what the user saw —
 * a lead, a listing, a builder — never by an id of the person.
 */
export async function blockUser(request: BlockRequest): Promise<BlockedPerson> {
  const response = await apiFetch('/v1/blocks', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not block them. Try again.');

  const parsed = zBlockedPerson.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function unblockUser(blockId: string): Promise<void> {
  const response = await apiFetch(`/v1/blocks/${encodeURIComponent(blockId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not unblock them. Try again.');
}

export async function fetchBlockedPeople(): Promise<BlockedPerson[]> {
  const response = await apiFetch('/v1/blocks', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the people you blocked.');

  const parsed = zBlockedPeople.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data.items;
}
