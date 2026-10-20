import { zSessionResponse } from '@buybuild/contracts/schemas';
import type { CompleteOnboardingRequest, SessionResponse } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/**
 * Saves the onboarding answers server-side.
 *
 * The same endpoint the website posts to, so an account finished on a phone is
 * finished on a laptop. The response carries the updated user — `isOnboarded`
 * is now true — which is what releases the route guard.
 */
export function completeOnboarding(
  answers: CompleteOnboardingRequest,
): Promise<SessionResponse> {
  return apiRequest('/v1/auth/onboarding', parsedWith(zSessionResponse), {
    method: 'POST',
    body: answers,
    fallbackError: 'Could not save your details. Please try again.',
  });
}
