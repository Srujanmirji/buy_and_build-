import { useQuery } from '@tanstack/react-query';
import { getPublicListing, listMyListings, searchListings, type ListingPurpose } from './estate.client';

export function useListings(purpose: ListingPurpose) {
  return useQuery({
    queryKey: ['listings', purpose],
    queryFn: () => searchListings(purpose),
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
