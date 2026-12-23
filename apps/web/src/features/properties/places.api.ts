import { zPlaceSummary, zPlaceSummaryLink } from '@buybuild/contracts/schemas';
import type { PlaceSummary, PlaceSummaryLink } from '@buybuild/contracts/types';
import { apiUrl } from '../../shared/api/api-origin';
import { problemError } from '../../shared/api/problem';

/**
 * City and locality pages.
 *
 * Public and unauthenticated, like search: these are read by the server
 * render, for strangers arriving from a search engine.
 */
export async function fetchPlaceCities(headers?: HeadersInit): Promise<PlaceSummaryLink[]> {
  const response = await fetch(apiUrl('/v1/listings/places'), { headers });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) throw problemError(response, json, 'Could not load the cities.');

  const parsed = zPlaceSummaryLink.array().safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** The slug the API gives a place: "Delhi NCR" → "delhi-ncr". Mirrors places.repository. */
export function placeSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Null when the place has no page — too few listings, or no such place. */
export async function fetchPlace(
  citySlug: string,
  localitySlug?: string,
  headers?: HeadersInit,
): Promise<PlaceSummary | null> {
  if (!citySlug) return null;
  const path = localitySlug
    ? `/v1/listings/places/${encodeURIComponent(citySlug)}/${encodeURIComponent(localitySlug)}`
    : // Most cities have no page yet, and a browser logs every 404 as an error.
      `/v1/listings/places/${encodeURIComponent(citySlug)}?ifMissing=empty`;

  const response = await fetch(apiUrl(path), { headers });
  if (response.status === 404) return null;

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not load this place.');

  const parsed = zPlaceSummary.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data.total === 0 ? null : parsed.data;
}
