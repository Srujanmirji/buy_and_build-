import { zSavedSearch } from '@buybuild/contracts/schemas';
import type { SavedSearch } from '@buybuild/contracts/types';
import { problemFrom } from './problem';
import { apiFetch } from './api-origin';

/** The signed-in buyer's saved searches, which alert them to new matches. */
export async function fetchSavedSearches(): Promise<SavedSearch[]> {
  const response = await apiFetch('/v1/listings/saved-searches', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load your saved searches.');
  const parsed = zSavedSearch.array().safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveSearch(input: {
  label: string;
  url: string;
  query: Record<string, string | number | undefined>;
}): Promise<SavedSearch> {
  const query = Object.fromEntries(
    Object.entries(input.query)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  );
  const response = await apiFetch('/v1/listings/saved-searches', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: input.label, url: input.url, query }),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save this search.');
  const parsed = zSavedSearch.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function deleteSavedSearch(id: string): Promise<void> {
  const response = await apiFetch(`/v1/listings/saved-searches/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not remove this search.');
}
