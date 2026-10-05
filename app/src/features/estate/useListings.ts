import { useQuery } from '@tanstack/react-query';
import { getPublicListing, searchListings, type ListingPurpose } from './estate.client';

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
