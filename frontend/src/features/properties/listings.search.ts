import { zListingSearchResult, zProblem, zPublicListing } from '@buybuild/contracts/schemas';
import type { ListingSearchResult, PublicListing } from '@buybuild/contracts/types';

export interface ListingFilters {
  city?: string;
  limit?: number;
  propertyType?: string;
  purpose?: string;
  q?: string;
  sort?: string;
}

/**
 * The public marketplace browse.
 *
 * Unauthenticated by design — this is the page a stranger lands on from a
 * search engine, and the endpoint returns only what is safe to show one.
 */
export async function searchListings(filters: ListingFilters): Promise<ListingSearchResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }

  const response = await fetch(`/v1/listings/search?${params}`);
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load listings.',
    );
  }

  const parsed = zListingSearchResult.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** One published listing, by its code. Null when there is no such listing. */
export async function fetchPublicListing(listingCode: string): Promise<PublicListing | null> {
  const response = await fetch(`/v1/listings/public/${encodeURIComponent(listingCode)}`);
  if (response.status === 404) return null;

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load the listing.',
    );
  }

  const parsed = zPublicListing.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
