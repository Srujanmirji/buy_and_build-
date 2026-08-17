import { zProblem, zSessionResponse } from '@buybuild/contracts/schemas';
import type { CompleteOnboardingRequest, SessionResponse } from '@buybuild/contracts/types';

/**
 * Persists the onboarding answers server-side.
 *
 * Until this existed the wizard only wrote to localStorage, so `is_onboarded`
 * stayed false in the database and every later sign-in — and every other
 * device — put the user back through the whole thing.
 *
 * `credentials: 'include'` matters: the session lives in an HttpOnly cookie, so
 * without it the request arrives unauthenticated and the API rejects it.
 */
export async function completeOnboarding(
  answers: CompleteOnboardingRequest,
): Promise<SessionResponse> {
  const response = await fetch('/v1/auth/onboarding', {
    body: JSON.stringify(answers),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });

  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success
        ? (problem.data.detail ?? problem.data.title)
        : 'Could not save your details. Please try again.',
    );
  }

  const session = zSessionResponse.safeParse(json);
  if (!session.success) {
    throw new Error('The server returned an unexpected response. Please try again.');
  }

  return session.data;
}
