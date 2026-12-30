import { problemError, problemFrom, ApiError } from './problem';
import {
  zListing,
  zOwnedListing,
  zListingDocument,
  zListingPhoto,
  zOwnListingPhoto,
  zListingVideo,
  zListingVoiceOver,
  zVideoUpload,
  zListingVerificationResult,
  zReviewListingDocumentsResult,
  zListingReportReceipt,
  zModerationQueueItem,
  zModerationResult,
  zReportedListingSummary,
  zResolveListingReportsResult,
} from '@buybuild/contracts/schemas';
import type {
  Listing,
  ListingDocument,
  ListingPhoto,
  ListingPhotoTag,
  OwnListingPhoto,
  UpdateListingPhotoRequest,
  ListingVerificationResult,
  ReviewListingDocumentsResult,
  SetListingAvailabilityRequest,
  SetListingPausedRequest,
  UpdateListingRequest,
  ListingReportReceipt,
  ModerateListingRequest,
  ModerationQueueItem,
  ModerationResult,
  ReportListingRequest,
  ReportedListingSummary,
  ResolveListingReportsRequest,
  ResolveListingReportsResult,
  SubmitListingRequest,
  StartListingDraftRequest,
  OwnedListing,
  ListingVideo,
  ListingVoiceOver,
} from '@buybuild/contracts/types';
import { apiFetch } from './api-origin';
/**
 * Property listings, read from and written to the server.
 *
 * Replaces the localStorage listing store. That mattered beyond tidiness: the
 * moderation queue is where the ₹400 referral award is spent, and an approval
 * that only existed in one browser could neither pay an agent nor be seen by
 * anyone else.
 */
async function request<T>(
  path: string,
  init: RequestInit,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, fallback);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

/**
 * Validates an array by validating each element.
 *
 * Hand-rolled rather than importing zod here: the frontend does not depend on
 * it, it only arrives transitively through the contracts package, and reaching
 * for a phantom dependency is how a build breaks later for no visible reason.
 */
const zListingArray = {
  safeParse(value: unknown) {
    if (!Array.isArray(value)) return { success: false as const };
    const listings: Listing[] = [];
    for (const item of value) {
      const parsed = zListing.safeParse(item);
      if (!parsed.success) return { success: false as const };
      listings.push(parsed.data);
    }
    return { success: true as const, data: listings };
  },
};

export function submitListing(listing: SubmitListingRequest): Promise<Listing> {
  return request(
    '/v1/listings',
    {
      body: JSON.stringify(listing),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zListing,
    'Could not submit your listing.',
  );
}

/** The post form's first step, saved as a server draft that only its poster can see. */
export function startListingDraft(body: StartListingDraftRequest): Promise<Listing> {
  return request(
    '/v1/listings/drafts',
    { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, method: 'POST' },
    zListing,
    'Could not save your draft.',
  );
}

/** A finished draft becomes a listing: live, or waiting for approval for an agent or builder. */
export function publishListingDraft(listingId: string): Promise<Listing> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/publish`,
    { method: 'POST' },
    zListing,
    'Could not post your listing.',
  );
}

/** Your own listing in any status, private fields included, to resume or edit it. */
export function fetchOwnListing(listingId: string): Promise<OwnedListing> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/edit`,
    {},
    zOwnedListing,
    'Could not load your listing.',
  );
}

/**
 * Every one of your own listings, newest first, page by page: ownership checks,
 * the draft offer and dashboard counts must see past the newest 100.
 */
export async function fetchMyListings(): Promise<Listing[]> {
  const all: Listing[] = [];
  for (;;) {
    const page = await fetchMyListingsPage(all.length);
    all.push(...page.items);
    // An empty page stops the walk even if the total is stale.
    if (page.items.length === 0 || all.length >= page.total) return all;
  }
}

/** The API's largest page of the owner's own listings. */
export const MY_LISTINGS_PAGE_SIZE = 100;

/**
 * One page of your own listings, newest first, and how many there are in all.
 * Without the X-Total-Count header (an API older than paging) the total is
 * what came back, so no "Show more" is offered for listings it cannot page.
 */
export async function fetchMyListingsPage(offset = 0): Promise<{ items: Listing[]; total: number }> {
  const response = await apiFetch(`/v1/listings?limit=${MY_LISTINGS_PAGE_SIZE}&offset=${offset}`, {
    credentials: 'include',
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not load your listings.');

  const parsed = zListingArray.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  const header = Number(response.headers.get('X-Total-Count') ?? Number.NaN);
  const total = Number.isInteger(header) && header >= 0 ? header : offset + parsed.data.length;
  return { items: parsed.data, total };
}

export function fetchModerationQueue(): Promise<ModerationQueueItem[]> {
  return request(
    '/v1/listings/admin/queue',
    {},
    zModerationQueueItem.array(),
    'Could not load the moderation queue.',
  );
}

/**
 * Takes down any listing the public can reach, or could again. The reason is
 * shown to the owner in full.
 */
export async function takeDownListing(listingId: string, reason: string): Promise<void> {
  await request(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/take-down`,
    {
      body: JSON.stringify({ reason }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zListing,
    'Could not take this listing down.',
  );
}

/**
 * Approving is a spending decision: the response reports whether the referring
 * agent was paid, and why not when they were not.
 */
export function moderateListing(
  listingId: string,
  decision: ModerateListingRequest,
): Promise<ModerationResult> {
  return request(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/moderate`,
    {
      body: JSON.stringify(decision),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zModerationResult,
    'Could not moderate this listing.',
  );
}

/**
 * The poster's own correction.
 *
 * Only what is sent changes; everything else is left as it stands. An edited
 * listing goes back into the moderation queue, which is why the status in the
 * response is worth re-reading rather than assumed.
 */
export function updateListing(listingId: string, patch: UpdateListingRequest): Promise<Listing> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}`,
    {
      body: JSON.stringify(patch),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zListing,
    'Could not save your changes.',
  );
}

/** Sold or rented — or back on the market when a deal falls through. */
export function setListingAvailability(
  listingId: string,
  body: SetListingAvailabilityRequest,
): Promise<Listing> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/availability`,
    {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zListing,
    'Could not change this listing.',
  );
}

/** The owner pauses a live listing (out of search, page answers 404) or resumes it. */
export function setListingPaused(listingId: string, body: SetListingPausedRequest): Promise<Listing> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/pause`,
    {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zListing,
    'Could not change this listing.',
  );
}

/** Another 60 days in search: an expired listing back live, or a live one kept live. */
export function renewListing(listingId: string): Promise<Listing> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/renew`,
    { method: 'POST' },
    zListing,
    'Could not renew this listing.',
  );
}

/** The poster deletes their own listing permanently: details, photos, video and documents. */
export async function deleteListing(listingId: string): Promise<void> {
  const response = await apiFetch(`/v1/listings/${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not delete this listing.');
}

/** A buyer reporting a listing. Signed in; the poster never learns who. */
export function reportListing(
  listingCode: string,
  report: ReportListingRequest,
): Promise<ListingReportReceipt> {
  return request(
    `/v1/listings/${encodeURIComponent(listingCode)}/reports`,
    {
      body: JSON.stringify(report),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zListingReportReceipt,
    'Could not send your report.',
  );
}

const zReportedListingArray = {
  safeParse(value: unknown) {
    if (!Array.isArray(value)) return { success: false as const };
    const rows: ReportedListingSummary[] = [];
    for (const item of value) {
      const parsed = zReportedListingSummary.safeParse(item);
      if (!parsed.success) return { success: false as const };
      rows.push(parsed.data);
    }
    return { success: true as const, data: rows };
  },
};

export function fetchReportedListings(): Promise<ReportedListingSummary[]> {
  return request(
    '/v1/listings/admin/reports',
    {},
    zReportedListingArray,
    'Could not load reported listings.',
  );
}

export function resolveListingReports(
  listingId: string,
  decision: ResolveListingReportsRequest,
): Promise<ResolveListingReportsResult> {
  return request(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/reports/resolve`,
    {
      body: JSON.stringify(decision),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zResolveListingReportsResult,
    'Could not resolve these reports.',
  );
}

// ── Ownership documents, and the badge they earn ─────────────────────────

/** Where a reviewer or the poster opens one. Never public. */
export function listingDocumentUrl(documentId: string): string {
  return `/v1/listings/documents/${encodeURIComponent(documentId)}`;
}

export function fetchMyListingDocuments(listingId: string): Promise<ListingDocument[]> {
  return requestList(
    `/v1/listings/${encodeURIComponent(listingId)}/documents`,
    'Could not load your documents.',
  );
}

export function fetchListingDocumentsForReview(listingId: string): Promise<ListingDocument[]> {
  return requestList(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/documents`,
    'Could not load the documents.',
  );
}

/** One file per kind: uploading again replaces what was there. */
export function uploadListingDocument(
  listingId: string,
  kind: string,
  file: File,
  signal?: AbortSignal,
): Promise<ListingDocument> {
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/documents/${encodeURIComponent(kind)}` +
      `?name=${encodeURIComponent(file.name)}`,
    { body: file, headers: { 'Content-Type': file.type }, method: 'PUT', signal },
    zListingDocument,
    'Could not upload that file.',
  );
}

/**
 * The badge. The server refuses to grant it to a listing with no document on
 * file, which is what the badge means.
 */
export function setListingVerification(
  listingId: string,
  isVerified: boolean,
  reason?: string,
): Promise<ListingVerificationResult> {
  return request(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/verification`,
    {
      body: JSON.stringify({ isVerified, reason }),
      headers: { 'Content-Type': 'application/json' },
      method: 'PATCH',
    },
    zListingVerificationResult,
    'Could not change this listing.',
  );
}

/** Staff tell the poster their documents were not accepted, or that more are needed. */
export function reviewListingDocuments(
  listingId: string,
  outcome: ReviewListingDocumentsResult['outcome'],
  reason: string,
): Promise<ReviewListingDocumentsResult> {
  return request(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/documents/review`,
    {
      body: JSON.stringify({ outcome, reason }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zReviewListingDocumentsResult,
    'Could not record that decision.',
  );
}

/** A list response, parsed item by item so one bad row is still a failure. */
async function requestList(path: string, fallback: string): Promise<ListingDocument[]> {
  const response = await apiFetch(path, { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) throw problemError(response, json, fallback);

  const parsed = Array.isArray(json)
    ? json.map((row) => zListingDocument.safeParse(row))
    : [];

  if (!Array.isArray(json) || parsed.some((row) => !row.success)) {
    throw new Error('The server returned an unexpected response.');
  }

  return parsed.map((row) => row.data as ListingDocument);
}

/** The photo types, size and counts the server takes: shared with the app's posting wizard. */
export {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
  MAX_FLOOR_PLANS,
  MAX_PHOTOS,
} from '@buybuild/utils/listing-form/post-photos';

/**
 * One photo or floor plan, sent as the request body. The first photo a listing
 * gets is its cover; the server keeps one cover while there are photos.
 */
export function uploadListingPhoto(
  listingId: string,
  file: File,
  options: { kind?: 'photo' | 'floor_plan'; tag?: ListingPhotoTag | null; signal?: AbortSignal } = {},
): Promise<ListingPhoto> {
  const query = new URLSearchParams();
  if (options.kind === 'floor_plan') query.set('kind', 'floor_plan');
  if (options.tag) query.set('tag', options.tag);
  const search = query.toString() ? `?${query.toString()}` : '';
  return request(
    `/v1/listings/${encodeURIComponent(listingId)}/photos${search}`,
    { body: file, headers: { 'Content-Type': file.type }, method: 'POST', signal: options.signal },
    zListingPhoto,
    'Could not upload that photo.',
  );
}

/**
 * Everything the owner has on one listing: photos (cover first), floor plans,
 * and media an admin removed (removedReason set).
 */
export async function fetchListingPhotos(listingId: string): Promise<OwnListingPhoto[]> {
  const response = await apiFetch(`/v1/listings/${encodeURIComponent(listingId)}/photos`, { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not load the photos.');

  const parsed = zOwnListingPhoto.array().safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Changes one photo: makes it the cover, or sets or clears its tag. */
export async function updateListingPhoto(
  listingId: string,
  photoId: string,
  patch: UpdateListingPhotoRequest,
  fallback = 'Could not save that photo.',
): Promise<void> {
  const response = await apiFetch(
    `/v1/listings/${encodeURIComponent(listingId)}/photos/${encodeURIComponent(photoId)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) throw await problemFrom(response, fallback);
}

/** Makes this photo the cover; the old cover stays as an ordinary photo. */
export function setListingCover(listingId: string, photoId: string): Promise<void> {
  return updateListingPhoto(listingId, photoId, { isCover: true }, 'Could not make that the cover photo.');
}

/** Sets what a photo shows, or clears it with null. */
export function setListingPhotoTag(listingId: string, photoId: string, tag: ListingPhotoTag | null): Promise<void> {
  return updateListingPhoto(listingId, photoId, { tag }, 'Could not save what this photo shows.');
}

/**
 * An admin takes one photo or floor plan off a listing; the owner sees the
 * reason. A 409 means it was already removed, which is the outcome wanted.
 */
export async function removeListingPhotoByAdmin(listingId: string, photoId: string, reason: string): Promise<void> {
  const response = await apiFetch(
    `/v1/listings/admin/${encodeURIComponent(listingId)}/photos/${encodeURIComponent(photoId)}/remove`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    },
  );
  if (!response.ok && response.status !== 409) {
    throw await problemFrom(response, 'Could not remove that photo.');
  }
}

/** Removes a photo; if it was the cover, the next one takes its place. */
export async function deleteListingPhoto(listingId: string, photoId: string): Promise<void> {
  const response = await apiFetch(
    `/v1/listings/${encodeURIComponent(listingId)}/photos/${encodeURIComponent(photoId)}`,
    { method: 'DELETE', credentials: 'include' },
  );
  if (!response.ok) throw await problemFrom(response, 'Could not remove that photo.');
}

/** A listing's streamed media: sent in pieces, one of each per listing. */
export type StreamedMedia = 'video' | 'voice-over';
type MediaFor = { video: ListingVideo; 'voice-over': ListingVoiceOver };
const MEDIA_SCHEMA = { video: zListingVideo, 'voice-over': zListingVoiceOver };
const MEDIA_NAME = { video: 'video', 'voice-over': 'voice-over' };

const mediaPath = (listingId: string, media: StreamedMedia) => `/v1/listings/${encodeURIComponent(listingId)}/${media}`;

/** The owner's finished video (or voice-over) on one of their listings, or null. */
export async function fetchListingVideo<M extends StreamedMedia = 'video'>(
  listingId: string,
  media: M = 'video' as M,
): Promise<MediaFor[M] | null> {
  const response = await apiFetch(mediaPath(listingId, media), { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, `Could not load the ${MEDIA_NAME[media]}.`);
  if (json === null) return null;
  const parsed = MEDIA_SCHEMA[media].safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data as MediaFor[M];
}

export async function removeListingVideo(listingId: string, media: StreamedMedia = 'video'): Promise<void> {
  const response = await apiFetch(mediaPath(listingId, media), {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, `Could not remove the ${MEDIA_NAME[media]}.`);
}

/** How many times one step of a video upload is sent before giving up. */
const UPLOAD_TRIES = 3;

/**
 * Sends again when no answer came or the server failed, a little later each
 * time. Only for steps the server can take twice without adding anything.
 */
async function retried<T>(send: (attempt: number) => Promise<T>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send(attempt);
    } catch (error) {
      const isDropped = error instanceof TypeError || (error instanceof ApiError && error.status >= 500);
      if (signal?.aborted || !isDropped || attempt === UPLOAD_TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      signal?.throwIfAborted();
    }
  }
}

/**
 * Uploads a video (or voice-over) in the pieces the API asks for, in order,
 * reporting the share sent so far. Pieces keep each request under the
 * proxy's body limit. A dropped piece is sent again. `signal` cancels until
 * the last piece is in: finishing publishes the file, so it is always heard out.
 */
export async function uploadListingVideo<M extends StreamedMedia = 'video'>(
  listingId: string,
  file: File,
  onProgress: (fraction: number) => void,
  media: M = 'video' as M,
  signal?: AbortSignal,
): Promise<MediaFor[M]> {
  const base = `${mediaPath(listingId, media)}/uploads`;
  const { uploadId, pieceBytes } = await request(
    base,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: file.type, sizeBytes: file.size }),
      signal,
    },
    zVideoUpload,
    'Could not start the upload.',
  );

  const pieces = Math.ceil(file.size / pieceBytes);
  for (let index = 0; index < pieces; index += 1) {
    await retried(async (attempt) => {
      const response = await apiFetch(`${base}/${uploadId}/pieces/${index}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file.slice(index * pieceBytes, (index + 1) * pieceBytes),
        signal,
      });
      if (response.ok) return;
      const problem = await problemFrom(response, 'The upload stopped. Try again.');
      // An earlier try arrived and only its answer was lost.
      if (attempt > 1 && problem.code === 'PIECE_OUT_OF_ORDER') return;
      throw problem;
    }, signal);
    onProgress((index + 1) / pieces);
  }

  const schema: { safeParse: (value: unknown) => { success: boolean; data?: MediaFor[M] } } = MEDIA_SCHEMA[media] as never;
  return retried(() =>
    request(`${base}/${uploadId}/complete`, { method: 'POST' }, schema, 'Could not finish the upload.'),
  );
}
