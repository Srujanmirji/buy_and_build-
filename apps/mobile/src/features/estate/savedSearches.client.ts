import { zSavedSearch } from '@buybuild/contracts/schemas';
import type { CreateSavedSearchRequest, SavedSearch } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** The account's saved searches, newest first. They alert on new matches, at most once a day. */
export function listSavedSearches(): Promise<SavedSearch[]> {
  return apiRequest(
    '/v1/listings/saved-searches',
    (json) => {
      if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');
      return json.map((row) => parsedWith(zSavedSearch)(row));
    },
    { fallbackError: 'Could not load your saved searches.' },
  );
}

/** Saving the same URL again updates it rather than adding a second. Ten at most. */
export function createSavedSearch(request: CreateSavedSearchRequest): Promise<SavedSearch> {
  return apiRequest('/v1/listings/saved-searches', parsedWith(zSavedSearch), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not save this search.',
  });
}

export function deleteSavedSearch(id: string): Promise<void> {
  return apiRequest(`/v1/listings/saved-searches/${encodeURIComponent(id)}`, () => undefined, {
    method: 'DELETE',
    fallbackError: 'Could not remove this search.',
  });
}
