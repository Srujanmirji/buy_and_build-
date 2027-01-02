import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getChecks, getInterestSummary, listMyWork, removeWork } from './owner.client';
import { sortWork } from './pastWork';

export function useInterestSummary(userId: string | null, listingCode: string) {
  return useQuery({
    queryKey: ['interest-summary', userId, listingCode],
    queryFn: () => getInterestSummary(listingCode),
    enabled: userId !== null,
  });
}

export function useMyWork(userId: string | null, providerId: string) {
  return useQuery({
    queryKey: ['my-work', userId, providerId],
    queryFn: () => listMyWork(providerId),
    enabled: userId !== null,
    select: sortWork,
  });
}

/** After a job is added or removed, the owner's list and the public page load again. */
export function useReloadWork() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['my-work'] }),
      queryClient.invalidateQueries({ queryKey: ['past-work'] }),
      queryClient.invalidateQueries({ queryKey: ['professional'] }),
    ]);
}

export function useRemoveWork() {
  const reload = useReloadWork();
  return useMutation({ mutationFn: removeWork, onSettled: reload });
}

/**
 * The checks of one business. They hold registration numbers, so nothing of
 * them is kept once the page is closed.
 */
export function useChecks(userId: string | null, providerId: string) {
  return useQuery({
    queryKey: ['checks', userId, providerId],
    queryFn: () => getChecks(providerId),
    enabled: userId !== null,
    gcTime: 0,
  });
}
