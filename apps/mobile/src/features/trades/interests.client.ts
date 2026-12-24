import { zListMyInterestsResponse, zShowInterestResult } from '@buybuild/contracts/schemas';
import type { MyInterest, ShowInterestRequest, ShowInterestResult } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** Tells a business that somebody wants its service. It is never told who. Showing it again updates it. */
export function showInterest(listingCode: string, body: ShowInterestRequest): Promise<ShowInterestResult> {
  return apiRequest(`/v1/providers/${encodeURIComponent(listingCode)}/interest`, parsedWith(zShowInterestResult), {
    method: 'POST',
    body,
    fallbackError: 'Could not send your interest.',
  });
}

/** The businesses this account showed interest in, newest first. */
export function listMyInterests(): Promise<MyInterest[]> {
  return apiRequest('/v1/providers/me/interests', parsedWith(zListMyInterestsResponse), {
    fallbackError: 'Could not load your interests.',
  });
}
