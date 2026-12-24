import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ShowInterestRequest } from '@buybuild/contracts/types';
import { listMyInterests, showInterest } from './interests.client';

const MINE = ['my-interests'] as const;

export function useMyInterests(userId: string | null) {
  return useQuery({
    queryKey: [...MINE, userId],
    queryFn: listMyInterests,
    enabled: userId !== null,
  });
}

export function useShowInterest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ listingCode, ...body }: ShowInterestRequest & { listingCode: string }) => showInterest(listingCode, body),
    // Not awaited: "Interest sent" is true as soon as the server says so, whether or not the list reloads.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: MINE }),
  });
}
