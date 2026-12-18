import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import type { ListingSearchResult } from '@buybuild/contracts/types';
import { mergePages } from '@/lib/pages';
import type { ListingAction } from './myListings';
import {
  deleteListing,
  getCityPlace,
  getPublicListing,
  getSimilarListings,
  getUnavailableListing,
  listMyListings,
  listMyListingsPage,
  listPlaces,
  renewListing,
  searchListings,
  setListingAvailability,
  setListingPaused,
  type ListingPurpose,
} from './estate.client';
import { nextSearchOffset, type SearchFilters } from './searchFilters';
import { mergePages as mergeMyPages, nextOffset } from './myListingsPaging';

const singleKey = (purpose: ListingPurpose, filters: SearchFilters) => ['listings', purpose, filters];
const pagesKey = (purpose: ListingPurpose, filters: SearchFilters) => ['listings', 'pages', purpose, filters];

/**
 * One page of a search: the filter sheet's "Show N" count and the home
 * carousel. Starts from the search screen's first page when it has one, so
 * opening Filters on the current search shows the count at once.
 */
export function useListings(purpose: ListingPurpose, filters: SearchFilters, isEnabled = true) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: singleKey(purpose, filters),
    queryFn: () => searchListings(purpose, filters),
    enabled: isEnabled,
    initialData: () =>
      queryClient.getQueryData<InfiniteData<ListingSearchResult, number>>(pagesKey(purpose, filters))
        ?.pages[0],
    initialDataUpdatedAt: () => queryClient.getQueryState(pagesKey(purpose, filters))?.dataUpdatedAt,
  });
}

/**
 * The search screen's results a page at a time; `data` is every loaded page as
 * one list. Its own key under 'listings', so an owner's action still refreshes
 * it, without sharing a cache entry with useListings' single page. It starts
 * from that page when the filter sheet has just fetched it, so applying filters
 * shows the results it previewed instead of a skeleton and a second request.
 */
export function useListingPages(purpose: ListingPurpose, filters: SearchFilters) {
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: pagesKey(purpose, filters),
    queryFn: ({ pageParam }) => searchListings(purpose, filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => nextSearchOffset(mergePages(pages).nextOffset) ?? undefined,
    select: (data) => mergePages(data.pages),
    initialData: () => {
      const first = queryClient.getQueryData<ListingSearchResult>(singleKey(purpose, filters));
      return first ? { pages: [first], pageParams: [0] } : undefined;
    },
    initialDataUpdatedAt: () => queryClient.getQueryState(singleKey(purpose, filters))?.dataUpdatedAt,
  });
}

export function useListing(listingCode: string) {
  return useQuery({
    queryKey: ['listing', listingCode],
    queryFn: () => getPublicListing(listingCode),
    enabled: listingCode !== '',
  });
}

/** The stub of a paused or expired listing; asked for only once the public page answered 404. */
export function useUnavailableListing(listingCode: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['listing-unavailable', listingCode],
    queryFn: () => getUnavailableListing(listingCode),
    enabled: isEnabled && listingCode !== '',
  });
}

export function useMyListings(userId: string | null) {
  return useQuery({
    queryKey: ['my-listings', userId],
    queryFn: listMyListings,
    enabled: userId !== null,
  });
}

/**
 * My listings (the full screen) a page at a time. Its key sits under
 * 'my-listings', so an owner's action refreshes it with the rest.
 */
export function useMyListingPages(userId: string | null) {
  return useInfiniteQuery({
    queryKey: ['my-listings', 'pages', userId],
    queryFn: ({ pageParam }) => listMyListingsPage(pageParam),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => nextOffset(pages),
    select: (data) => mergeMyPages(data.pages),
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
    case 'renew':
    case 'keep_live':
      return renewListing(listingId);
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
