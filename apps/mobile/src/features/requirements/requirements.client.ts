import {
  zBuyerRequirementPage,
  zMyBuyerRequirement,
  zRequirementAnswer,
  zRequirementResponse,
  zRequirementResponseResult,
} from '@buybuild/contracts/schemas';
import type {
  BuyerRequirementPage,
  BuyerRequirementRequest,
  MyBuyerRequirement,
  RequirementAnswer,
  RequirementReplyRequest,
  RequirementResponse,
  RequirementResponseResult,
  RespondToRequirementRequest,
  UpdateBuyerRequirementRequest,
} from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';
import { boardQuery, type BoardFilters } from './board';

/**
 * Buyer requirements. The buyer's number arrives only in `buyerPhone` on a
 * board item or a respond result, to someone who has responded and only if the
 * buyer chose to share it. Nothing here logs it or puts it in a path.
 */
const BASE = '/v1/listings/requirements';

export function fetchMyRequirements(): Promise<MyBuyerRequirement[]> {
  return apiRequest(`${BASE}/mine`, parsedWith(zMyBuyerRequirement.array()), {
    fallbackError: 'Could not load your requirements.',
  });
}

export function postRequirement(body: BuyerRequirementRequest): Promise<MyBuyerRequirement> {
  return apiRequest(BASE, parsedWith(zMyBuyerRequirement), {
    method: 'POST',
    body,
    fallbackError: 'Could not post your requirement.',
  });
}

export function updateRequirement(id: string, patch: UpdateBuyerRequirementRequest): Promise<MyBuyerRequirement> {
  return apiRequest(`${BASE}/${encodeURIComponent(id)}`, parsedWith(zMyBuyerRequirement), {
    method: 'PATCH',
    body: patch,
    fallbackError: 'Could not save your changes.',
  });
}

/** Deletes it and every response to it, for good. 204, no body. */
export function deleteRequirement(id: string): Promise<void> {
  return apiRequest(`${BASE}/${encodeURIComponent(id)}`, () => undefined, {
    method: 'DELETE',
    fallbackError: 'Could not delete your requirement.',
  });
}

export function fetchRequirementResponses(id: string): Promise<RequirementResponse[]> {
  return apiRequest(`${BASE}/${encodeURIComponent(id)}/responses`, parsedWith(zRequirementResponse.array()), {
    fallbackError: 'Could not load the responses.',
  });
}

export function fetchBoard(
  filters: BoardFilters,
  offset: number,
  signal?: AbortSignal,
): Promise<BuyerRequirementPage> {
  return apiRequest(`${BASE}${boardQuery(filters, offset)}`, parsedList(zBuyerRequirementPage), {
    fallbackError: 'Could not load requirements.',
    signal,
  });
}

export function respondToRequirement(id: string, body: RespondToRequirementRequest): Promise<RequirementResponseResult> {
  return apiRequest(`${BASE}/${encodeURIComponent(id)}/responses`, parsedWith(zRequirementResponseResult), {
    method: 'POST',
    body,
    fallbackError: 'Could not send your response.',
  });
}

/** The buyer answers one response, giving that person their name and number. 204, no body. */
export function replyToResponse(requirementId: string, responseId: string, body: RequirementReplyRequest): Promise<void> {
  const path = `${BASE}/${encodeURIComponent(requirementId)}/responses/${encodeURIComponent(responseId)}/reply`;
  return apiRequest(path, () => undefined, { method: 'POST', body, fallbackError: 'Could not send your answer.' });
}

/** Buyers who answered this person. The one read that carries their numbers: nothing stores or logs it. */
export function fetchRequirementAnswers(): Promise<RequirementAnswer[]> {
  return apiRequest(`${BASE}/answers`, parsedWith(zRequirementAnswer.array()), {
    fallbackError: 'Could not load the answers.',
  });
}
