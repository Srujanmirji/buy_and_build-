import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlockRequest, BlockedPeople, BlockedPerson } from '@buybuild/contracts/types';
import { listState } from '@/lib/listState';
import { blockThen } from './blockFlow';
import { blockUser, fetchBlockedPeople, sendReport, unblockUser } from './blocks.client';
import { announceBlocked } from './confirmBlock';
import { createPendingUnblock } from './pendingUnblock';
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
  const queryClient = useQueryClient();
  const list = { queryKey: ['blocked-people'] };

  return useMutation({
    mutationFn: (blockId: string) => unblockUser(blockId),
    // Off the list at once, and back if the server says no.
    onMutate: async (blockId) => {
      await queryClient.cancelQueries(list);
      const before = queryClient.getQueriesData<BlockedPeople>(list);
      queryClient.setQueriesData<BlockedPeople>(list, (data) =>
        data ? { ...data, items: data.items.filter((person) => person.id !== blockId) } : data,
      );
      return { before };
    },
    onError: (_error, _blockId, context) => context?.before.forEach(([key, data]) => queryClient.setQueryData(key, data)),
    onSettled: refresh,
  });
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

/**
 * The Blocked people page, with Undo (see `createPendingUnblock`). Signed in
 * only. Draw `UndoBar` (which reads itself out) whatever `state` is:
 * unblocking the only person leaves the list empty with Undo still to offer.
 */
export function useBlockedList(userId: string | null) {
  const query = useBlockedPeople(userId);
  const unblock = useUnblock();
  const [pending, setPending] = useState<BlockedPerson | null>(null);
  // `mutate` keeps its identity, so the queue made on the first render stays good.
  const send = unblock.mutate;
  const [queue] = useState(() => createPendingUnblock((person) => send(person.id), setPending));

  useFocusEffect(useCallback(() => () => queue.flush(), [queue]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') queue.flush();
    });
    return () => subscription.remove();
  }, [queue]);

  const people = query.data?.items.filter((person) => person.id !== pending?.id);

  return {
    state: listState(people, query.error),
    people: people ?? [],
    error: query.error?.message ?? null,
    unblockError: unblock.error?.message ?? null,
    isRefreshing: query.isRefetching,
    refetch: () => void query.refetch(),
    /** Who the Undo bar names, or null for no bar. */
    pending,
    unblock: (person: BlockedPerson) => {
      unblock.reset();
      queue.start(person);
    },
    undo: queue.undo,
  };
}

export function useReport(subject: ReportSubject) {
  return useMutation({ mutationFn: (report: ReportBody) => sendReport(subject, report) });
}
