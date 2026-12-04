import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlockRequest, ReportListingRequest } from '@buybuild/contracts/types';
import { blockUser, fetchBlockedPeople, reportListing, unblockUser } from './blocks.client';

/** A block or an unblock changes the leads shown, their counts, and the Blocked people list. */
function useRefreshAfterBlock() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['received-reveals', 'received-reveal-counts', 'blocked-people'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}

export function useBlock() {
  const refresh = useRefreshAfterBlock();
  return useMutation({ mutationFn: (request: BlockRequest) => blockUser(request), onSuccess: refresh });
}

export function useUnblock() {
  const refresh = useRefreshAfterBlock();
  return useMutation({ mutationFn: (blockId: string) => unblockUser(blockId), onSuccess: refresh });
}

export function useBlockedPeople(userId: string | null) {
  return useQuery({ queryKey: ['blocked-people', userId], queryFn: fetchBlockedPeople, enabled: userId !== null });
}

export function useReportListing() {
  return useMutation({
    mutationFn: ({ listingCode, report }: { listingCode: string; report: ReportListingRequest }) =>
      reportListing(listingCode, report),
  });
}
