import {
  zGetCityPlaceResponse,
  zGetLocalityPlaceResponse,
  zGetShortlistResponse,
  zGetSimilarListingsResponse,
  zListing,
  zListingDocument,
  zListingPhoto,
  zListingVideo,
  zListListingPhotosResponse,
  zListMyListingDocumentsResponse,
  zListingSearchResult,
  zListPlacesResponse,
  zOwnedListing,
  zPincodePlace,
  zPublicListing,
  zUnavailableListing,
  zVideoUpload,
} from '@buybuild/contracts/schemas';
import type {
  Listing,
  ListingDocument,
  ListingPhoto,
  ListingPhotoTag,
  ListingSearchResult,
  ListingVideo,
  OwnListingPhoto,
  OwnedListing,
  PincodePlace,
  PlaceSummary,
  Shortlist,
  SimilarListings,
  PlaceSummaryLink,
  UpdateListingPhotoRequest,
  PublicListing,
  StartListingDraftRequest,
  UnavailableListing,
  UpdateListingRequest,
} from '@buybuild/contracts/types';
import { apiRequest, apiUpload, parsedList, parsedWith } from '@/lib/api';
import { retryDropped, sendInPieces, type UploadOptions } from '@/lib/upload';
import { UPLOAD_LIMIT_MS } from '@/lib/network';
import { MAX_DOCUMENT_BYTES } from './post/documents';
import { fireAndForget, nullWhenNotFound } from './listingPage';
import {
  MY_LISTINGS_PAGE_SIZE,
  MY_LISTINGS_WALK_SIZE,
  totalCount,
  walkAll,
  type ListingsPage,
} from './myListingsPaging';
import { searchQuery, type SearchFilters } from './searchFilters';

/** Starts a server draft from the first step's answers; nobody but the poster sees it. */
export function startListingDraft(request: StartListingDraftRequest): Promise<Listing> {
  return apiRequest('/v1/listings/drafts', parsedWith(zListing), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not save your draft.',
  });
}

/** Saves answers to a draft (or edits a listing). Purpose and who is posting never change here. */
export function updateListing(listingId: string, patch: UpdateListingRequest): Promise<Listing> {
  return apiRequest(`/v1/listings/${encodeURIComponent(listingId)}`, parsedWith(zListing), {
    method: 'PATCH',
    body: patch,
    fallbackError: 'Could not save your answers.',
  });
}

/** A finished draft becomes a listing: live, or waiting for approval for an agent or builder. */
export function publishListingDraft(listingId: string): Promise<Listing> {
  return apiRequest(`/v1/listings/${encodeURIComponent(listingId)}/publish`, parsedWith(zListing), {
    method: 'POST',
    fallbackError: 'Could not post your listing.',
  });
}

/** One of your own listings in any status, private fields included, to resume or edit it. */
export function getOwnListing(listingId: string): Promise<OwnedListing> {
  return apiRequest(
    `/v1/listings/${encodeURIComponent(listingId)}/edit`,
    parsedWith(zOwnedListing),
    {
      fallbackError: 'Could not load your saved listing.',
    },
  );
}

/**
 * City, state and the areas a pincode covers, from India Post's list, so the
 * city is spelled the way listings are searched. A 404 says it is unknown.
 */
export function lookupPincode(pincode: string, signal?: AbortSignal): Promise<PincodePlace> {
  return apiRequest(`/v1/geo/pincodes/${encodeURIComponent(pincode)}`, parsedWith(zPincodePlace), {
    anonymous: true,
    fallbackError: 'Could not check that pincode.',
    signal,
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
 * One page at a time; `offset` is how many are already loaded.
 */
export function searchListings(
  purpose: ListingPurpose,
  filters: SearchFilters,
  offset = 0,
  signal?: AbortSignal,
): Promise<ListingSearchResult> {
  return apiRequest(
    `/v1/listings/search?${searchQuery(purpose, filters, offset)}`,
    parsedList(zListingSearchResult),
    { anonymous: true, signal, fallbackError: 'Could not load properties.' },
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
 * The stub of a paused or expired listing, for its "no longer available" page.
 * Null for any other code: a 404 here means there is no such stub.
 */
export async function getUnavailableListing(
  listingCode: string,
): Promise<UnavailableListing | null> {
  return nullWhenNotFound(() =>
    apiRequest(
      `/v1/listings/public/${encodeURIComponent(listingCode)}/unavailable`,
      parsedWith(zUnavailableListing),
      { anonymous: true, fallbackError: 'Could not load this property.' },
    ),
  );
}

/**
 * Counts one view. Fire and forget: the answer is ignored and a failure is
 * silent. Signed in, so the server can leave the owner's own opens out.
 */
export function recordListingView(listingCode: string): void {
  fireAndForget(() =>
    apiRequest(`/v1/listings/public/${encodeURIComponent(listingCode)}/views`, noContent, {
      method: 'POST',
      fallbackError: 'Could not count this view.',
    }),
  );
}

/**
 * This account's own listings, in every state — including the reviewer's note
 * when one was taken down, which until now a poster had no way to read.
 */
export function listMyListings(): Promise<Listing[]> {
  return walkAll((offset) => listMyListingsPage(offset, MY_LISTINGS_WALK_SIZE));
}

/** One page of the owner's listings, newest first, and how many there are in all (X-Total-Count). */
export function listMyListingsPage(
  offset = 0,
  limit = MY_LISTINGS_PAGE_SIZE,
): Promise<ListingsPage> {
  return apiRequest(
    `/v1/listings?limit=${limit}&offset=${offset}`,
    (json, response) => {
      if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');
      const items = json.map((row) => parsedWith(zListing)(row));
      return {
        items,
        total: totalCount(response.headers.get('X-Total-Count'), offset, items.length),
      };
    },
    { fallbackError: 'Could not load your listings.' },
  );
}

/**
 * The owner's pause: it leaves search and its page answers 404 until resumed.
 * Only live → paused and paused → live; anything else is a 409 whose detail
 * says why, so a listing our team hid can't be brought back this way.
 */
export function setListingPaused(listingId: string, isPaused: boolean): Promise<Listing> {
  return apiRequest(`/v1/listings/${encodeURIComponent(listingId)}/pause`, parsedWith(zListing), {
    method: 'PATCH',
    body: { isPaused },
    fallbackError: isPaused ? 'Could not pause this listing.' : 'Could not resume this listing.',
  });
}

/**
 * Another 60 days in search, for an expired listing or a live one in its last
 * week. Anything else is a 409 whose detail says why.
 */
export function renewListing(listingId: string): Promise<Listing> {
  return apiRequest(`/v1/listings/${encodeURIComponent(listingId)}/renew`, parsedWith(zListing), {
    method: 'POST',
    fallbackError: 'Could not renew this listing.',
  });
}

/** Sold or rented (false), or back on the market (true). Its page stays up and says so. */
export function setListingAvailability(listingId: string, isAvailable: boolean): Promise<Listing> {
  return apiRequest(
    `/v1/listings/${encodeURIComponent(listingId)}/availability`,
    parsedWith(zListing),
    {
      method: 'PATCH',
      body: { isAvailable },
      fallbackError: 'Could not change this listing.',
    },
  );
}

/** Permanent: photos, documents and saves go with it. The screen asks first. */
export function deleteListing(listingId: string): Promise<void> {
  return apiRequest(`/v1/listings/${encodeURIComponent(listingId)}`, noContent, {
    method: 'DELETE',
    fallbackError: 'Could not delete this listing.',
  });
}

/**
 * One photo or floor plan onto the account's own listing. The server strips
 * location data and makes the first photo the cover (never a floor plan), as
 * it does for the website. Returns what it stored.
 */
export async function uploadListingPhoto(
  listingId: string,
  photo: { uri: string; mimeType: string },
  options: { kind?: ListingPhoto['kind']; tag?: ListingPhotoTag | null } & UploadOptions = {},
): Promise<ListingPhoto> {
  const query = new URLSearchParams();
  if (options.kind === 'floor_plan') query.set('kind', 'floor_plan');
  // The server refuses a tag on a floor plan.
  else if (options.tag) query.set('tag', options.tag);
  const search = query.toString() ? `?${query.toString()}` : '';
  // A local file: or content: URI read into a Blob, which fetch sends as the body.
  const blob = await (await fetch(photo.uri)).blob();
  return apiUpload(
    `/v1/listings/${encodeURIComponent(listingId)}/photos${search}`,
    blob,
    photo.mimeType,
    'A photo did not upload.',
    parsedWith(zListingPhoto),
    'POST',
    {},
    { signal: options.signal, onProgress: options.onProgress },
  );
}

/**
 * The listing's one video, sent as the website sends it: started, then in
 * pieces the server sizes (each under any proxy's body limit), then finished.
 * Finishing replaces any video it had.
 */
export async function uploadListingVideo(
  listingId: string,
  video: { uri: string; type: string },
  upload: UploadOptions = {},
): Promise<ListingVideo> {
  const base = `/v1/listings/${encodeURIComponent(listingId)}/video/uploads`;
  // A local file: or content: URI read into a Blob; its size is the one the server checks against.
  const blob = await (await fetch(video.uri)).blob();
  const { uploadId, pieceBytes } = await apiRequest(base, parsedWith(zVideoUpload), {
    method: 'POST',
    body: { contentType: video.type, sizeBytes: blob.size },
    fallbackError: 'Could not start the upload.',
  });
  await sendInPieces(
    blob,
    pieceBytes,
    (index, piece, options) =>
      apiUpload(
        `${base}/${encodeURIComponent(uploadId)}/pieces/${index}`,
        piece,
        'application/octet-stream',
        'The upload stopped. Try again.',
        () => undefined,
        'PUT',
        {},
        options,
      ),
    upload,
  );
  // Safe to ask again: a finished upload answers as it did the first time.
  return retryDropped(
    () =>
      apiRequest(`${base}/${encodeURIComponent(uploadId)}/complete`, parsedWith(zListingVideo), {
        method: 'POST',
        fallbackError: 'Could not finish the upload.',
        // The server joins and stores the whole video before it answers.
        limitMs: UPLOAD_LIMIT_MS,
      }),
    upload.signal,
  );
}

/** Photos (cover first) and floor plans on one of the account's own listings; ones an admin removed are left out. */
export async function listListingPhotos(listingId: string): Promise<OwnListingPhoto[]> {
  const media = await apiRequest(
    `/v1/listings/${encodeURIComponent(listingId)}/photos`,
    parsedWith(zListListingPhotosResponse),
    {
      fallbackError: 'Could not load the photos.',
    },
  );
  return media.filter((item) => item.removedReason === null);
}

/** What the poster has on file against their listing: private to them and a reviewer, newest first. */
export function listMyListingDocuments(listingId: string): Promise<ListingDocument[]> {
  return apiRequest(
    `/v1/listings/${encodeURIComponent(listingId)}/documents`,
    parsedWith(zListMyListingDocumentsResponse),
    {
      fallbackError: 'Could not load your documents.',
    },
  );
}

/** Proof of ownership or authorisation, one per kind: sending again replaces what was there. */
export async function uploadListingDocument(
  listingId: string,
  kind: ListingDocument['kind'],
  file: { uri: string; mimeType: string; name: string },
  upload: UploadOptions = {},
): Promise<ListingDocument> {
  // A local file: or content: URI read into a Blob; the API's 8MB is checked against its real size.
  const blob = await (await fetch(file.uri)).blob();
  if (blob.size > MAX_DOCUMENT_BYTES)
    throw new Error('That file is over 8MB. Send a smaller scan or photo.');
  return apiUpload(
    `/v1/listings/${encodeURIComponent(listingId)}/documents/${encodeURIComponent(kind)}?${new URLSearchParams({ name: file.name })}`,
    blob,
    file.mimeType,
    'Could not upload that file.',
    parsedWith(zListingDocument),
    'PUT',
    {},
    upload,
  );
}

/** Makes a photo the cover (only ever true), or sets or clears what it shows. */
export function updateListingPhoto(
  listingId: string,
  photoId: string,
  patch: UpdateListingPhotoRequest,
): Promise<OwnListingPhoto[]> {
  return apiRequest(
    `/v1/listings/${encodeURIComponent(listingId)}/photos/${encodeURIComponent(photoId)}`,
    parsedWith(zListListingPhotosResponse),
    {
      method: 'PATCH',
      body: patch,
      fallbackError: patch.isCover
        ? 'Could not make that the cover photo.'
        : 'Could not save what this photo shows.',
    },
  );
}

/** Removes a photo or floor plan; if it was the cover, the next photo takes its place. */
export function deleteListingPhoto(listingId: string, photoId: string): Promise<void> {
  return apiRequest(
    `/v1/listings/${encodeURIComponent(listingId)}/photos/${encodeURIComponent(photoId)}`,
    noContent,
    {
      method: 'DELETE',
      fallbackError: 'Could not remove that photo.',
    },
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
  return apiRequest(
    `/v1/listings/places/${encodeURIComponent(citySlug)}`,
    parsedWith(zGetCityPlaceResponse),
    {
      anonymous: true,
      fallbackError: 'Could not load localities.',
    },
  );
}

/** One locality's counts and middle prices; null where it has too few listings for a page. */
export function getLocalityPlace(
  citySlug: string,
  localitySlug: string,
): Promise<PlaceSummary | null> {
  return nullWhenNotFound(() =>
    apiRequest(
      `/v1/listings/places/${encodeURIComponent(citySlug)}/${encodeURIComponent(localitySlug)}`,
      parsedWith(zGetLocalityPlaceResponse),
      { anonymous: true, fallbackError: 'Could not load prices here.' },
    ),
  );
}

/** The signed-in buyer's saved homes, newest first. One sold or rented since stays, with isAvailable false. */
export function getShortlist(): Promise<Shortlist> {
  return apiRequest('/v1/listings/shortlist', parsedWith(zGetShortlistResponse), {
    fallbackError: 'Could not load your saved homes.',
  });
}

/** 204 with no body: there is nothing to parse. */
const noContent = (): void => undefined;

/** Saving twice is not an error, so a retry is safe. */
export function saveListing(listingCode: string): Promise<void> {
  return apiRequest(`/v1/listings/shortlist/${encodeURIComponent(listingCode)}`, noContent, {
    method: 'PUT',
    fallbackError: 'Could not save this home.',
  });
}

export function unsaveListing(listingCode: string): Promise<void> {
  return apiRequest(`/v1/listings/shortlist/${encodeURIComponent(listingCode)}`, noContent, {
    method: 'DELETE',
    fallbackError: 'Could not remove this home.',
  });
}

/** Up to six listings like this one; empty when nothing is alike. */
export function getSimilarListings(listingCode: string): Promise<SimilarListings> {
  return apiRequest(
    `/v1/listings/public/${encodeURIComponent(listingCode)}/similar`,
    parsedList(zGetSimilarListingsResponse),
    { anonymous: true, fallbackError: 'Could not load similar homes.' },
  );
}
