import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ProviderStatusChange, UpdateProviderRequest } from '@buybuild/contracts/types';
import { lookupPincode } from '@/features/estate/estate.client';
import { useHiddenCodes, useSkipHiddenPages } from '@/features/reveals/useHiddenCodes';
import { mergePages, visiblePages } from '@/lib/pages';
import { useSession } from '@/lib/sessionContext';
import { businessViewer } from './myBusinesses';
import { sortWork } from './pastWork';
import { canRetryLookup, searchArea, type ProviderFilter } from './providerSearch';
import {
  changeBusinessStatus,
  getBusinessProfile,
  getPublicProvider,
  listDistrictAreas,
  listMyProviders,
  listProvider,
  searchProviders,
  updateBusiness,
} from './trades.client';

/** The district the directory is for, from the buyer's pincode; see `searchArea`. */
export function useSearchArea(pincode: string | null, isAll: boolean) {
  const place = useQuery({
    queryKey: ['pincode', pincode],
    queryFn: ({ signal }) => lookupPincode(pincode ?? '', signal),
    enabled: pincode !== null,
    staleTime: Infinity,
  });
  return {
    ...searchArea({ pincode, isAll, district: place.data?.district, hasFailed: place.isError }),
    district: place.data?.district ?? null,
    latitude: place.data?.latitude ?? null,
    longitude: place.data?.longitude ?? null,
    hasFailed: place.isError,
    canRetry: canRetryLookup(place.error),
    /** Looks the pincode up again; the list then loads for its district by itself. */
    retry: place.refetch,
  };
}

/**
 * The directory a page at a time, once its area is known; `data` is every
 * loaded page as one list, without the businesses of people the user blocked.
 */
export function useProviders({ trade, city, areas = [], q = '' }: ProviderFilter, isReady: boolean) {
  const { providers: hidden } = useHiddenCodes();
  const query = useInfiniteQuery({
    queryKey: ['providers', trade, city, q, areas],
    queryFn: ({ pageParam, signal }) => searchProviders({ trade, city, areas, q }, pageParam, signal),
    enabled: isReady,
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergePages(pages).nextOffset ?? undefined,
    select: (data) => visiblePages(data.pages, hidden),
  });
  useSkipHiddenPages(query);
  return query;
}

/** How many the chosen neighbourhoods would list, for the sheet's button. */
export function useProviderCount(filter: ProviderFilter, isOpen: boolean) {
  return useQuery({
    queryKey: ['provider-count', filter.trade, filter.city, filter.q ?? '', filter.areas ?? []],
    queryFn: async ({ signal }) => (await searchProviders(filter, 0, signal)).total,
    enabled: isOpen,
  });
}

/** The named areas of a district, nearest to the pincode first when we know where that is. */
export function useDistrictAreas(
  district: string | null,
  latitude: number | null,
  longitude: number | null,
  isOpen: boolean,
) {
  return useQuery({
    queryKey: ['district-areas', district, latitude, longitude],
    queryFn: () => listDistrictAreas(district ?? '', latitude, longitude),
    enabled: isOpen && district !== null,
    staleTime: Infinity,
  });
}

export function useProvider(listingCode: string) {
  return useQuery({
    queryKey: ['provider', listingCode],
    queryFn: () => getPublicProvider(listingCode),
    enabled: listingCode !== '',
  });
}

/** Whether the person looking at a business's page is its owner; see `businessViewer`. */
export function useBusinessViewer(listingCode: string) {
  const { user } = useSession();
  const mine = useMyProviders(user?.id ?? null);
  return businessViewer({
    isSignedIn: user !== null,
    mine: mine.data,
    isStuck: mine.isError || mine.fetchStatus === 'paused',
    listingCode,
  });
}

/** The row of your own business with this code, when it is one of yours. */
export function useOwnBusiness(listingCode: string) {
  const { user } = useSession();
  return useMyProviders(user?.id ?? null).data?.find((each) => each.listingCode === listingCode);
}

const profileQuery = (listingCode: string) => ({
  queryKey: ['past-work', listingCode],
  queryFn: () => getBusinessProfile(listingCode),
  enabled: listingCode !== '',
});

/** A business's past work, photos first. */
export function usePastWork(listingCode: string) {
  return useQuery({
    ...profileQuery(listingCode),
    select: ({ portfolio }) => sortWork(portfolio),
  });
}

/** The languages, qualifications and services a business added, from the same answer as its past work. */
export function useBusinessProfile(listingCode: string) {
  return useQuery(profileQuery(listingCode));
}

export function useMyProviders(userId: string | null) {
  return useQuery({
    queryKey: ['my-providers', userId],
    queryFn: listMyProviders,
    enabled: userId !== null,
  });
}

/** After a change, the owner's list and the public directory load again. */
function useReloadBusinesses() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['my-providers'] }),
      queryClient.invalidateQueries({ queryKey: ['providers'] }),
      queryClient.invalidateQueries({ queryKey: ['provider'] }),
    ]);
}

/** Lists a new business, so Your business and Sell show it at once. */
export function useListBusiness() {
  const reload = useReloadBusinesses();
  return useMutation({ mutationFn: listProvider, onSuccess: reload });
}

/** Pause, resume, unlist, or send back for review. */
export function useBusinessAction() {
  const reload = useReloadBusinesses();
  return useMutation({
    mutationFn: ({ listingCode, action }: { listingCode: string; action: ProviderStatusChange['action'] }) =>
      changeBusinessStatus(listingCode, action),
    onSettled: reload,
  });
}

/** Saves an edit; build `changes` with `buildBusinessEdit`, which refuses an empty one. */
export function useEditBusiness() {
  const reload = useReloadBusinesses();
  return useMutation({
    mutationFn: ({ listingCode, changes }: { listingCode: string; changes: UpdateProviderRequest }) =>
      updateBusiness(listingCode, changes),
    onSettled: reload,
  });
}
