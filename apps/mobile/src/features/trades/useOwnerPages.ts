import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getInterestSummary, listMyWork, removeWork } from './owner.client';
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
    ]);
}

export function useRemoveWork() {
  const reload = useReloadWork();
  return useMutation({ mutationFn: removeWork, onSettled: reload });
}
