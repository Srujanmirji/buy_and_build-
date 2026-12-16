import { fromOwnedListing, savePatch, startRequest } from '@buybuild/utils/listing-form/post-draft';
import {
  deleteListing,
  fetchOwnListing,
  startListingDraft,
  updateListing,
} from '../api/listings.api';

/** Carried in the router's state to the post form, which shows it above the form. */
export interface PostAgainNotice {
  listingCode: string;
  /** What staff wrote when they took the old listing down; empty when none was recorded. */
  reason: string;
}

/** Where the post form opens on a draft. */
export const postDraftPath = (draftId: string) => `/properties/post?draft=${encodeURIComponent(draftId)}`;

/**
 * Starts a NEW server draft from an old listing's details, for a listing that
 * was rejected, taken down or archived and cannot be edited.
 *
 * Only the answers are copied. Photos, floor plans, video and documents stay
 * with the old listing: the poster adds them again, and the form says so.
 * The old listing is left exactly as it was.
 */
export async function startPostAgain(listingId: string): Promise<string> {
  const owned = await fetchOwnListing(listingId);
  const copy = fromOwnedListing(owned);
  const started = await startListingDraft(startRequest(copy));
  try {
    // Nothing has been sent for this draft yet, so the whole text goes with it.
    await updateListing(started.id, savePatch(copy, {}));
  } catch (cause) {
    // A half-filled draft nobody asked for would sit in their list.
    await deleteListing(started.id).catch(() => undefined);
    throw cause;
  }
  return started.id;
}

/** What the post form was opened with, if it was opened by "Post again". */
export function readPostAgainNotice(state: unknown): PostAgainNotice | null {
  if (typeof state !== 'object' || state === null || !('postAgain' in state)) return null;
  const { postAgain } = state as { postAgain: Partial<PostAgainNotice> | null };
  if (!postAgain || typeof postAgain.listingCode !== 'string') return null;
  return { listingCode: postAgain.listingCode, reason: typeof postAgain.reason === 'string' ? postAgain.reason : '' };
}
