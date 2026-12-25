import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateProviderRequest } from '@buybuild/contracts/types';
import { lookupPincode } from '@/features/estate/estate.client';
import { useHiddenCodes, useSkipHiddenPages } from '@/features/reveals/useHiddenCodes';
import { mergePages, visiblePages } from '@/lib/pages';
import type { BusinessAction } from './myBusinesses';
import { canRetryLookup, searchArea, type ProviderFilter } from './providerSearch';
import {
  changeBusinessStatus,
  getPublicProvider,
  listMyProviders,
  listProvider,
  searchProviders,
  updateBusiness,
} from './trades.client';

/** The district the directory is for, from the buyer's pincode; see `searchArea`. */
export function useSearchArea(pincode: string | null, isAll: boolean) {
  const place = useQuery({
    queryKey: ['pincode', pincode],
    queryFn: () => lookupPincode(pincode ?? ''),
    enabled: pincode !== null,
    staleTime: Infinity,
  });
  return {
    ...searchArea({ pincode, isAll, district: place.data?.district, hasFailed: place.isError }),
    district: place.data?.district ?? null,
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
export function useProviders({ trade, city, q = '' }: ProviderFilter, isReady: boolean) {
  const { providers: hidden } = useHiddenCodes();
  const query = useInfiniteQuery({
    queryKey: ['providers', trade, city, q],
    queryFn: ({ pageParam }) => searchProviders({ trade, city, q }, pageParam),
    enabled: isReady,
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergePages(pages).nextOffset ?? undefined,
    select: (data) => visiblePages(data.pages, hidden),
  });
  useSkipHiddenPages(query);
  return query;
}

export function useProvider(listingCode: string) {
  return useQuery({
    queryKey: ['provider', listingCode],
    queryFn: () => getPublicProvider(listingCode),
    enabled: listingCode !== '',
  });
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

/** Pause, resume or unlist. */
export function useBusinessAction() {
  const reload = useReloadBusinesses();
  return useMutation({
    mutationFn: ({ listingCode, action }: { listingCode: string; action: BusinessAction }) =>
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
