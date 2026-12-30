import { zSuggestPlacesResponse } from '@buybuild/contracts/schemas';
import type { PlaceSuggestion } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** Cities, areas and pincodes anywhere in India that match what was typed. */
export function suggestPlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  return apiRequest(`/v1/geo/suggest?q=${encodeURIComponent(query)}`, parsedWith(zSuggestPlacesResponse), {
    anonymous: true,
    signal,
    fallbackError: 'Could not search cities.',
  });
}
