import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listState } from '@/lib/listState';
import type { SubjectType } from './contactState';
import { revealedPage } from './revealedList';
import type { SetLeadStatusRequest } from '@buybuild/contracts/types';
import {
  fetchContactReveals,
  fetchReceivedRevealCounts,
  fetchReceivedReveals,
  revealContact,
  setLeadStatus,
} from './reveals.client';

/** Only asked for when somebody is signed in — signed out it is a 401. */
export function useContactReveals(userId: string | null) {
  return useQuery({
    queryKey: ['contact-reveals', userId],
    queryFn: fetchContactReveals,
    enabled: userId !== null,
  });
}

/** "Numbers you have revealed", for a signed-in account only: signed out it stays loading. */
export function useRevealedList(userId: string | null) {
  const query = useContactReveals(userId);
  const page = query.data ? revealedPage(query.data) : undefined;

  return {
    state: listState(page?.rows, query.error),
    page,
    /** Also set over old rows, when a reload failed. */
    error: query.error?.message ?? null,
    isRefreshing: query.isRefetching,
    refetch: () => void query.refetch(),
  };
}

/**
 * Revealing changes the allowance either way — one fewer on success, and a
 * refusal means the count the screen showed was stale — so both refresh it.
 */
export function useRevealContact() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contact-reveals'] });

  return useMutation({
    mutationFn: (subject: { subjectType: SubjectType; subjectCode: string }) =>
      revealContact(subject.subjectType, subject.subjectCode),
    onSuccess: refresh,
    onError: refresh,
  });
}

/** The owner's side: who has asked for this account's number. */
export function useReceivedReveals(userId: string | null) {
  return useQuery({
    queryKey: ['received-reveals', userId],
    queryFn: fetchReceivedReveals,
    enabled: userId !== null,
  });
}

export function useReceivedRevealCounts(userId: string | null) {
  return useQuery({
    queryKey: ['received-reveal-counts', userId],
    queryFn: fetchReceivedRevealCounts,
    enabled: userId !== null,
  });
}

/** Saves a lead's status and note, then rereads the list so every screen agrees. */
export function useSetLeadStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ revealId, request }: { revealId: string; request: SetLeadStatusRequest }) =>
      setLeadStatus(revealId, request),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['received-reveals'] }),
  });
}
