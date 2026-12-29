import { apiFetch } from './api-origin';
import { problemError } from './problem';
import {
  zListingSearchResult,
  zPublicListing,
  zSimilarListings,
  zUnavailableListing,
} from '@buybuild/contracts/schemas';
import type { ListingSearchResult, PublicListing, UnavailableListing } from '@buybuild/contracts/types';

export interface ListingFilters {
  availableBy?: string;
  /** Comma-separated counts; 0 is a 1 RK, 4 means four or more. */
  bedrooms?: string;
  city?: string;
  /** Comma-separated. */
  furnishing?: string;
  listedBy?: string;
  parking?: string;
  possession?: string;
  verified?: string;
  /** Seller badges, comma-separated: owner_unverified, agent_verified. */
  postedBy?: string;
  tenant?: string;
  pets?: string;
  nonVeg?: string;
  pgFor?: string;
  food?: string;
  sharing?: string;
  /** Area bounds in whole sq ft. */
  minAreaSqft?: number;
  maxAreaSqft?: number;
  /** 'true' keeps only listings with a photo. */
  hasPhotos?: string;
  /** '1'..'4': at least this many bathrooms. */
  minBathrooms?: string;
  /** Comma-separated directions, e.g. 'east,north_east'. */
  facing?: string;
  /** 'new' or 'resale'. */
  transactionType?: string;
  /** Comma-separated: freehold, leasehold, cooperative_society, power_of_attorney. */
  ownership?: string;
  /** Comma-separated amenity keys; `amenitiesMatch` says all (default) or any. */
  amenities?: string;
  amenitiesMatch?: string;
  /** Whole floors; 0 is the ground floor. */
  minFloor?: string;
  maxFloor?: string;
  /** Built at most this many years ago. */
  maxAgeYears?: string;
  /** 'true' keeps RERA approved or registered listings. */
  reraApproved?: string;
  limit?: number;
  /** Rows to skip: page 2 of 24 is offset 24. */
  offset?: number;
  maxPricePaise?: number;
  minPricePaise?: number;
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
export async function searchListings(
  filters: ListingFilters,
  headers?: HeadersInit,
  signal?: AbortSignal,
): Promise<ListingSearchResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }

  const response = await apiFetch(`/v1/listings/search?${params}`, { headers, signal });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, 'Could not load listings.');
  }

  const parsed = zListingSearchResult.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** One published listing, by its code. Null when there is no such listing. */
export async function fetchPublicListing(listingCode: string, headers?: HeadersInit): Promise<PublicListing | null> {
  const response = await apiFetch(`/v1/listings/public/${encodeURIComponent(listingCode)}`, { headers });
  if (response.status === 404) return null;

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw problemError(response, json, 'Could not load the listing.');
  }

  const parsed = zPublicListing.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** The stub of a paused or expired listing, for its "no longer available" page. Null for any other listing. */
export async function fetchUnavailableListing(
  listingCode: string,
  headers?: HeadersInit,
): Promise<UnavailableListing | null> {
  const response = await apiFetch(`/v1/listings/public/${encodeURIComponent(listingCode)}/unavailable`, { headers });
  if (response.status === 404) return null;

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw problemError(response, json, 'Could not load the listing.');
  }

  const parsed = zUnavailableListing.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Counts one view. Best effort: the answer is ignored and a failure is silent. */
export function recordListingView(listingCode: string): void {
  void apiFetch(`/v1/listings/public/${encodeURIComponent(listingCode)}/views`, {
    method: 'POST',
    credentials: 'include',
  }).catch((): null => null);
}

/** Live listings like this one, for the bottom of its page. */
export async function fetchSimilarListings(listingCode: string, headers?: HeadersInit): Promise<PublicListing[]> {
  const response = await apiFetch(`/v1/listings/public/${encodeURIComponent(listingCode)}/similar`, { headers });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw problemError(response, json, 'Could not load similar properties.');
  }

  const parsed = zSimilarListings.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data.items;
}
