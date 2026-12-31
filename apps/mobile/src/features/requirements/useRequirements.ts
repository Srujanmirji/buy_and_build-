import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BuyerRequirementRequest,
  MyBuyerRequirement,
  RespondToRequirementRequest,
  UpdateBuyerRequirementRequest,
} from '@buybuild/contracts/types';
import { ApiError } from '@/lib/api';
import { failureMessage } from './requirementState';
import { mergeBoardPages, type BoardFilters } from './board';
import {
  deleteRequirement,
  fetchBoard,
  fetchMyRequirements,
  fetchRequirementAnswers,
  fetchRequirementResponses,
  postRequirement,
  replyToResponse,
  respondToRequirement,
  updateRequirement,
} from './requirements.client';

const MINE = ['requirements', 'mine'] as const;

export function useMyRequirements(userId: string | null) {
  return useQuery({
    queryKey: [...MINE, userId],
    queryFn: fetchMyRequirements,
    enabled: userId !== null,
  });
}

/** Loaded on demand, when the buyer opens a requirement's responses. */
export function useRequirementResponses(id: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['requirements', 'responses', id],
    queryFn: () => fetchRequirementResponses(id),
    enabled: isEnabled,
  });
}

function useRefreshMine() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: MINE });
}

export function usePostRequirement() {
  const queryClient = useQueryClient();
  const refresh = useRefreshMine();
  return useMutation({
    mutationFn: (body: BuyerRequirementRequest) => postRequirement(body),
    // The reload is not waited for: the form is done with what was typed as soon as the server
    // has it. So the new one goes on top of a loaded list here, as the server orders it.
    onSuccess: (sent) => {
      queryClient.setQueriesData<MyBuyerRequirement[]>(
        { queryKey: MINE },
        (list) => list && [sent, ...list.filter(({ id }) => id !== sent.id)],
      );
      void refresh();
    },
  });
}

export function useUpdateRequirement() {
  const refresh = useRefreshMine();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateBuyerRequirementRequest }) => updateRequirement(id, patch),
    // A refusal (the cap, a removal) means the list on screen was stale: reread it either way.
    onSettled: refresh,
  });
}

export function useDeleteRequirement() {
  const refresh = useRefreshMine();
  return useMutation({
    mutationFn: (id: string) => deleteRequirement(id),
    onSettled: refresh,
  });
}

/** The board, a page at a time. A 403 is an answer ("not eligible yet"), so it is not retried. */
export function useBoard(userId: string | null, filters: BoardFilters) {
  return useInfiniteQuery({
    queryKey: ['requirements', 'board', userId, filters],
    queryFn: ({ pageParam, signal }) => fetchBoard(filters, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergeBoardPages(pages).nextOffset ?? undefined,
    select: (data) => mergeBoardPages(data.pages),
    enabled: userId !== null,
    retry: (count, error) => !(error instanceof ApiError && error.status === 403) && count < 1,
  });
}

export function useRespond() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: RespondToRequirementRequest }) => respondToRequirement(id, body),
  });
}

/** The sentence for a failed request: the API's refusals in the app's words, anything else as it came. */
export function describeFailure(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return failureMessage(error, fallback);
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export function useReply(requirementId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ responseId, message }: { responseId: string; message: string }) =>
      replyToResponse(requirementId, responseId, message ? { message } : {}),
    // Sent or refused as stale, the card on screen is out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['requirements', 'responses', requirementId] }),
  });
}

export function useRequirementAnswers(userId: string | null) {
  return useQuery({
    queryKey: ['requirements', 'answers', userId],
    queryFn: fetchRequirementAnswers,
    enabled: userId !== null,
    // Opened from "A buyer answered you": a list held from before would not have them.
    refetchOnMount: 'always',
  });
}
