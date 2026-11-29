import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListingAction } from './myListings';
import {
  deleteListing,
  getCityPlace,
  getPublicListing,
  getSimilarListings,
  listMyListings,
  listPlaces,
  searchListings,
  setListingAvailability,
  setListingPaused,
  type ListingPurpose,
} from './estate.client';
import type { SearchFilters } from './searchFilters';

export function useListings(purpose: ListingPurpose, filters: SearchFilters, isEnabled = true) {
  return useQuery({
    queryKey: ['listings', purpose, filters],
    queryFn: () => searchListings(purpose, filters),
    enabled: isEnabled,
  });
}

export function useListing(listingCode: string) {
  return useQuery({
    queryKey: ['listing', listingCode],
    queryFn: () => getPublicListing(listingCode),
    enabled: listingCode !== '',
  });
}

export function useMyListings(userId: string | null) {
  return useQuery({
    queryKey: ['my-listings', userId],
    queryFn: listMyListings,
    enabled: userId !== null,
  });
}

/** Cities change slowly; an hour stale is fine and saves a request per Home visit. */
const PLACES_STALE_MS = 60 * 60 * 1000;

export function usePlaces() {
  return useQuery({ queryKey: ['places'], queryFn: listPlaces, staleTime: PLACES_STALE_MS });
}

export function useCityPlace(citySlug: string | null) {
  return useQuery({
    queryKey: ['place', citySlug],
    queryFn: () => getCityPlace(citySlug ?? ''),
    enabled: citySlug !== null,
    staleTime: PLACES_STALE_MS,
  });
}

export function useSimilarListings(listingCode: string) {
  return useQuery({
    queryKey: ['similar', listingCode],
    queryFn: () => getSimilarListings(listingCode),
    enabled: listingCode !== '',
  });
}

function runAction(listingId: string, action: ListingAction): Promise<unknown> {
  switch (action) {
    case 'pause':
      return setListingPaused(listingId, true);
    case 'resume':
      return setListingPaused(listingId, false);
    case 'mark_unavailable':
      return setListingAvailability(listingId, false);
    case 'put_back':
      return setListingAvailability(listingId, true);
    case 'delete':
      return deleteListing(listingId);
  }
}

/**
 * One ⋯ action on the owner's listing. Either way the list is reread: on
 * success it changed, and a 409 means what the screen showed was stale.
 * Search and the public page change too, so those are dropped as well.
 */
export function useListingAction() {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
      queryClient.invalidateQueries({ queryKey: ['listings'] }),
      queryClient.invalidateQueries({ queryKey: ['listing'] }),
    ]);
  return useMutation({
    mutationFn: ({ listingId, action }: { listingId: string; action: ListingAction }) => runAction(listingId, action),
    onSettled: refresh,
  });
}
