import {
  zProblem,
  zProviderSearchResult,
  zPublicProvider,
} from '@buybuild/contracts/schemas';
import type {
  ListProviderRequest,
  ProviderSearchResult,
  PublicProvider,
} from '@buybuild/contracts/types';

export interface ProviderFilters {
  category?: string;
  city?: string;
  q?: string;
  sort?: string;
}

/** The public trade directory. Unauthenticated by design. */
export async function searchProviders(filters: ProviderFilters): Promise<ProviderSearchResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }

  const response = await fetch(`/v1/providers/search?${params}`);
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load providers.',
    );
  }

  const parsed = zProviderSearchResult.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}


/**
 * Lists the signed-in user's business.
 *
 * Sends no rating, no verification flag and no listing code — the server
 * decides all three, and would ignore them anyway.
 */
export async function listProvider(input: ListProviderRequest): Promise<PublicProvider> {
  const response = await fetch('/v1/providers', {
    body: JSON.stringify(input),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not list your business.',
    );
  }

  const parsed = zPublicProvider.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
