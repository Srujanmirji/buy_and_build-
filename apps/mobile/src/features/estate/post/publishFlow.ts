import type { Listing } from '@buybuild/contracts/types';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import type { UploadOptions } from '../../../lib/upload.ts';
import { saveDraft, type DraftApi } from './draftFlow.ts';
import { advisedRefusal } from './postingErrors.ts';
import { mediaRefusal, type Refusal } from './postErrors.ts';

/**
 * Posting the draft (mobile posting M5), as the website does: the review's
 * answers are saved, the draft is published, and only then does a picked
 * video go up. Pure apart from the injected API, so it is tested without a phone.
 */

/** A video picked on the phone, waiting to go up once the listing is live. */
export interface PickedVideo {
  uri: string;
  type: string;
  size: number;
}

/** A video that did not go up, and why when retrying cannot help (storage full, file too large). */
export interface FailedVideo {
  video: PickedVideo;
  refusal: string | null;
}

export interface PublishApi extends DraftApi {
  publish: (id: string) => Promise<Listing>;
  /** The account's listings: says whether a post whose reply was lost went through. */
  listMine: () => Promise<Listing[]>;
  uploadVideo: (listingId: string, video: PickedVideo, upload?: UploadOptions) => Promise<unknown>;
}

export type PublishResult =
  | { kind: 'posted'; listing: Listing; saved: OwnerListingDraft; failedVideo: FailedVideo | null }
  /** Nothing went live: the draft is kept as it was saved, to post again. */
  | { kind: 'failed'; message: string; refusal: Refusal; saved: OwnerListingDraft };

const failed = (cause: unknown, saved: OwnerListingDraft): PublishResult => {
  const refusal = advisedRefusal(cause, 'Could not post your listing. Try again.');
  return { kind: 'failed', message: refusal.message, refusal, saved };
};

/**
 * Saves the review, posts the draft, then sends the video. A refused save or
 * post keeps the draft; a video that does not go up is handed back to retry
 * on the after-post screen, since the listing is live by then and must not be
 * posted a second time.
 */
export async function publishDraft(
  draft: OwnerListingDraft,
  video: PickedVideo | null,
  api: PublishApi,
  onStarted?: (started: OwnerListingDraft) => void,
  upload?: UploadOptions,
): Promise<PublishResult> {
  let saved = draft;
  let listing: Listing;
  try {
    saved = await saveDraft(draft, api, (started) => {
      saved = started;
      onStarted?.(started);
    }, 'review');
  } catch (cause) {
    return failed(cause, saved);
  }
  try {
    listing = await api.publish(saved.serverId);
  } catch (cause) {
    const live = await postedAnyway(saved.serverId, api);
    if (!live) return failed(cause, saved);
    listing = live;
  }
  const failedVideo = video ? await sendVideo(listing.id, video, api, upload) : null;
  return { kind: 'posted', listing, saved, failedVideo };
}

/** The listing when a post that seemed to fail went through (its reply was lost), else null. */
async function postedAnyway(id: string, api: Pick<PublishApi, 'listMine'>): Promise<Listing | null> {
  try {
    const listing = (await api.listMine()).find((each) => each.id === id);
    return listing && listing.status !== 'draft' ? listing : null;
  } catch {
    return null;
  }
}

/** Sends only the video; returns it again, with the API's reason when it is one retrying cannot fix, if it did not go up. */
export async function sendVideo(
  listingId: string,
  video: PickedVideo,
  api: Pick<PublishApi, 'uploadVideo'>,
  upload?: UploadOptions,
): Promise<FailedVideo | null> {
  try {
    await api.uploadVideo(listingId, video, upload);
    return null;
  } catch (cause) {
    return { video, refusal: mediaRefusal(cause) };
  }
}
