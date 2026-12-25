import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ShowInterestRequest } from '@buybuild/contracts/types';
import { useHiddenCodes } from '@/features/reveals/useHiddenCodes';
import { listMyInterests, showInterest } from './interests.client';

const MINE = ['my-interests'] as const;

export function useMyInterests(userId: string | null) {
  const { providers: hidden } = useHiddenCodes();
  return useQuery({
    queryKey: [...MINE, userId],
    queryFn: listMyInterests,
    enabled: userId !== null,
    // A blocked person's business leaves the list; unblocking brings it back.
    select: (items) => items.filter((interest) => !hidden.has(interest.listingCode)),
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
