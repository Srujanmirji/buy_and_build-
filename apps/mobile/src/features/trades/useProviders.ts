import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mergePages } from '@/lib/pages';
import type { BusinessAction } from './myBusinesses';
import {
  changeBusinessStatus,
  getPublicProvider,
  listMyProviders,
  searchProviders,
  type Trade,
} from './trades.client';

/** The directory a page at a time; `data` is every loaded page as one list. */
export function useProviders(trade: Trade | null) {
  return useInfiniteQuery({
    queryKey: ['providers', trade],
    queryFn: ({ pageParam }) => searchProviders(trade, pageParam),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergePages(pages).nextOffset ?? undefined,
    select: (data) => mergePages(data.pages),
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

/** Pause, resume or unlist; then the owner's list and the public directory load again. */
export function useBusinessAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ listingCode, action }: { listingCode: string; action: BusinessAction }) =>
      changeBusinessStatus(listingCode, action),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-providers'] }),
        queryClient.invalidateQueries({ queryKey: ['providers'] }),
        queryClient.invalidateQueries({ queryKey: ['provider'] }),
      ]),
  });
}
