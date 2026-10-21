import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { mergeProviderPages } from './providerDisplay';
import { getPublicProvider, listMyProviders, searchProviders, type Trade } from './trades.client';

/** The directory a page at a time; `data` is every loaded page as one list. */
export function useProviders(trade: Trade | null) {
  return useInfiniteQuery({
    queryKey: ['providers', trade],
    queryFn: ({ pageParam }) => searchProviders(trade, pageParam),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergeProviderPages(pages).nextOffset ?? undefined,
    select: (data) => mergeProviderPages(data.pages),
  });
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
