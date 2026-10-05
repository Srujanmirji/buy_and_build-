import { useQuery } from '@tanstack/react-query';
import { getPublicProvider, searchProviders, type Trade } from './trades.client';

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
