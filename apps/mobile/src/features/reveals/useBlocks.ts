import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlockRequest } from '@buybuild/contracts/types';
import { blockThen } from './blockFlow';
import { blockUser, fetchBlockedPeople, sendReport, unblockUser } from './blocks.client';
import { announceBlocked } from './confirmBlock';
import type { ReportBody, ReportSubject } from './reportSubjects';

/**
 * A block or an unblock changes the leads shown, their counts, the Blocked people
 * list, and the requirements: the board, the buyer's own and their responses.
 */
function useRefreshAfterBlock() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['received-reveals', 'received-reveal-counts', 'blocked-people', 'requirements'].map((key) =>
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

/** A block followed by the alert with Undo. `onBlocked` closes the sheet it came from. */
export function useBlockWithUndo() {
  const block = useBlock();
  const unblock = useUnblock();
  const blockWithUndo = (request: BlockRequest, onBlocked: () => void) =>
    void blockThen(block.mutateAsync, request, (person) => {
      onBlocked();
      announceBlocked(person, () => unblock.mutate(person.id));
    });
  return { blockWithUndo, isBlocking: block.isPending, blockError: block.error };
}

export function useBlockedPeople(userId: string | null) {
  return useQuery({ queryKey: ['blocked-people', userId], queryFn: fetchBlockedPeople, enabled: userId !== null });
}

export function useReport(subject: ReportSubject) {
  return useMutation({ mutationFn: (report: ReportBody) => sendReport(subject, report) });
}
