import { useQuery } from '@tanstack/react-query';
import { getInterestSummary } from './owner.client';

export function useInterestSummary(userId: string | null, listingCode: string) {
  return useQuery({
    queryKey: ['interest-summary', userId, listingCode],
    queryFn: () => getInterestSummary(listingCode),
    enabled: userId !== null,
  });
}
