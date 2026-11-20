import {
  zGetCityPlaceResponse,
  zListing,
  zListingSearchResult,
  zListPlacesResponse,
  zPublicListing,
} from '@buybuild/contracts/schemas';
import type {
  Listing,
  ListingSearchResult,
  PlaceSummary,
  PlaceSummaryLink,
  PublicListing,
  SubmitListingRequest,
} from '@buybuild/contracts/types';
import { apiRequest, apiUpload, parsedWith } from '@/lib/api';
import { searchQuery, type SearchFilters } from './searchFilters';

/**
 * Posts a property listing.
 *
 * It goes live the moment the server accepts it — sellers do not wait on a
 * queue — and an admin queue lists everything live-but-unreviewed so a bad
 * listing can be taken down. That is the website's behaviour too; the app is
 * not a softer door into the same table.
 */
export function submitListing(request: SubmitListingRequest): Promise<Listing> {
  return apiRequest('/v1/listings', parsedWith(zListing), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not post your listing.',
  });
}

export type ListingPurpose = PublicListing['purpose'];

/**
 * Published listings, for anybody — no account needed to look.
 *
 * The server only ever sends the stranger-safe shape: the locality, never the
 * exact address, and never the poster's name or phone number. So there is
 * nothing on these screens that could leak a contact, because it never
 * arrives.
 *
 * ponytail: 60 is the API's ceiling and it has no paging, so a 61st listing
 * would silently not appear. Fine at eight. Add an offset to the endpoint
 * before the client lists more than about fifty.
 */
export function searchListings(purpose: ListingPurpose, filters: SearchFilters): Promise<ListingSearchResult> {
  return apiRequest(
    `/v1/listings/search?${searchQuery(purpose, filters)}`,
    parsedWith(zListingSearchResult),
    { anonymous: true, fallbackError: 'Could not load properties.' },
  );
}

/**
 * One published listing. A listing that was taken down answers 404, not 403,
 * so this cannot be used to confirm a hidden listing exists.
 */
export function getPublicListing(listingCode: string): Promise<PublicListing> {
  return apiRequest(
    `/v1/listings/public/${encodeURIComponent(listingCode)}`,
    parsedWith(zPublicListing),
    { anonymous: true, fallbackError: 'Could not load this property.' },
  );
}

/**
 * This account's own listings, in every state — including the reviewer's note
 * when one was taken down, which until now a poster had no way to read.
 */
export function listMyListings(): Promise<Listing[]> {
  return apiRequest(
    '/v1/listings',
    (json) => {
      if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');
      return json.map((row) => parsedWith(zListing)(row));
    },
    { fallbackError: 'Could not load your listings.' },
  );
}

/**
 * One photo onto the account's own listing. The server strips location data
 * and makes the first photo the cover, as it does for the website.
 */
export async function uploadListingPhoto(listingId: string, photo: { uri: string; mimeType: string }): Promise<void> {
  // A local file: or content: URI read into a Blob, which fetch sends as the body.
  const blob = await (await fetch(photo.uri)).blob();
  await apiUpload(
    `/v1/listings/${encodeURIComponent(listingId)}/photos`,
    blob,
    photo.mimeType,
    'A photo did not upload.',
  );
}

/**
 * The cities with enough live listings to have a page, busiest first. Home
 * picks its city from these, so no city name is written into the app.
 */
export function listPlaces(): Promise<PlaceSummaryLink[]> {
  return apiRequest('/v1/listings/places', parsedWith(zListPlacesResponse), {
    anonymous: true,
    fallbackError: 'Could not load cities.',
  });
}

/** One city: its newest listings and its localities, busiest first (Discover's "Popular in"). */
export function getCityPlace(citySlug: string): Promise<PlaceSummary> {
  return apiRequest(`/v1/listings/places/${encodeURIComponent(citySlug)}`, parsedWith(zGetCityPlaceResponse), {
    anonymous: true,
    fallbackError: 'Could not load localities.',
  });
}
