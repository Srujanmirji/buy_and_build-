import { useQuery } from '@tanstack/react-query';
import { getPublicProvider, listMyProviders, searchProviders, type Trade } from './trades.client';

export function useProviders(trade: Trade | null) {
  return useQuery({
    queryKey: ['providers', trade],
    queryFn: () => searchProviders(trade),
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
