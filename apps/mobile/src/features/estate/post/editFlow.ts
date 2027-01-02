import type { Listing, OwnedListing, UpdateListingRequest } from '@buybuild/contracts/types';
import {
  changedFields,
  draftKey,
  fromOwnedListing,
  startRequest,
  savePatch,
  stepPatch,
  withoutRefusedAnswers,
  type SentText,
} from '@buybuild/utils/listing-form/post-draft';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/**
 * Editing a posted listing in the posting wizard, and starting a new listing
 * from an old one (Post again), as the website does. Pure apart from the
 * injected API, so both are tested without a phone.
 */

/** Statuses that open the wizard to edit. A draft is finished, not edited; rejected and archived listings are posted again. */
const NOT_EDITABLE = new Set(['draft', 'rejected', 'archived']);

export const canEdit = (status: string): boolean => !NOT_EDITABLE.has(status);

/** A taken-down or archived listing cannot be edited: it is posted again, as a new listing. */
export const canPostAgain = (status: string): boolean =>
  status === 'rejected' || status === 'archived';

/** What the server holds for each answer, as of the last load or save: an edit sends only what differs from it. */
export interface EditBaseline {
  patch: UpdateListingRequest;
  sent: SentText;
}

export interface EditSession {
  draft: OwnerListingDraft;
  baseline: EditBaseline;
}

/** A posted listing as the form holds it. The confirmation was given when it was posted, so it is not asked again. */
export function openForEdit(owned: OwnedListing): EditSession {
  const loaded = fromOwnedListing(owned);
  const sent: SentText = {
    title: owned.listing.title,
    description: owned.listing.description ?? '',
  };
  return {
    draft: { ...loaded, isOwner: true },
    baseline: { patch: stepPatch(loaded, sent), sent },
  };
}

/**
 * The answers that differ from the server's copy. Compared with refused text
 * still in, so text left alone is not mistaken for text rubbed out; text the
 * server would refuse is left out, and its step says why.
 */
export function editChanges(
  draft: OwnerListingDraft,
  baseline: EditBaseline,
): UpdateListingRequest {
  return withoutRefusedAnswers(changedFields(baseline.patch, stepPatch(draft, baseline.sent)));
}

export const FIXED_ANSWERS_MESSAGE =
  'Who is posting and rent or sale cannot change on a posted listing.';

export interface EditSave {
  baseline: EditBaseline;
  /** The save sent the listing back to our team to check. */
  isAwaitingCheck: boolean;
}

/**
 * Sends only what changed, so an edit never rewrites what the owner left
 * alone, and says whether the server put the listing back in review (its own
 * answer, not a guess). Who is posting and rent or sale never change on a
 * posted listing: nothing here may start another one.
 */
export async function saveEdit(
  draft: OwnerListingDraft,
  baseline: EditBaseline,
  api: { update: (id: string, patch: UpdateListingRequest) => Promise<Pick<Listing, 'status'>> },
): Promise<EditSave> {
  if (!draft.serverId || draft.serverKey !== draftKey(draft))
    throw new Error(FIXED_ANSWERS_MESSAGE);
  const changed = editChanges(draft, baseline);
  if (Object.keys(changed).length === 0) return { baseline, isAwaitingCheck: false };
  const saved = await api.update(draft.serverId, changed);
  return {
    isAwaitingCheck: saved.status === 'pending_review',
    baseline: {
      patch: { ...baseline.patch, ...changed },
      sent: {
        title: changed.title ?? baseline.sent.title,
        description: changed.description ?? baseline.sent.description,
      },
    },
  };
}

/** What editing does for this listing, said before the owner saves (the website's wording and the API's rule). */
export function editExplainer(role: OwnerListingDraft['role'], status: string): string {
  if (status === 'pending_review')
    return 'Your listing is waiting for our team. Your changes are saved as you go.';
  if (role === 'agent' || role === 'builder') {
    return 'Changes are saved as you go. Changing what buyers decide on, such as the price, area, location, title or description, sends a live listing back to our team to check before it shows again.';
  }
  return status === 'published'
    ? 'Your listing usually stays live while you edit. If your account is registered as an agent or builder, a change to the price, area, location, title or description sends it back to our team first. Changes are saved as you go.'
    : 'Changes are saved as you go.';
}

/**
 * Said on the location step of an edit: the API drops the Verified badge when
 * where the property is changes, the private unit number and address included.
 */
export const placeNote = (isEditing: boolean, step: string): string =>
  isEditing && step === 'location'
    ? 'Changing where the property is, even the private unit number, removes the Verified badge if your listing has one. Only our team can give it back.'
    : '';

const SAVED_AS_YOU_GO = 'Changes are saved as you go.';

/** `editExplainer`'s words as the card draws them: the first sentence as its heading, saving said last. */
export function explainerParts(text: string): { title: string; body: string; saved: string } {
  const [first = '', ...rest] = text
    .split('. ')
    .map((sentence) => (sentence.endsWith('.') ? sentence : `${sentence}.`));
  const isSavedLast = rest.at(-1) === SAVED_AS_YOU_GO;
  return {
    title: first.slice(0, -1),
    body: (isSavedLast ? rest.slice(0, -1) : rest).join(' '),
    saved: isSavedLast ? SAVED_AS_YOU_GO : '',
  };
}

/** The word beside the price once an edit is saved; none where no plain word fits. */
export function editBadge(status: string, isAwaitingCheck: boolean): string | null {
  if (isAwaitingCheck || status === 'pending_review') return 'Waiting for approval';
  if (status === 'published') return 'Live';
  return status === 'paused' ? 'Paused' : null;
}

/** The line after the last save. */
export function editedNotice(isAwaitingCheck: boolean, isLive: boolean): string {
  if (isAwaitingCheck)
    return 'Your changes are saved. Our team checks them before your listing shows again.';
  return isLive ? 'Buyers see the new version now.' : 'Your changes are saved.';
}

export interface PostAgainApi {
  getOwn: (listingId: string) => Promise<OwnedListing>;
  start: (request: ReturnType<typeof startRequest>) => Promise<Pick<Listing, 'id'>>;
  update: (id: string, patch: UpdateListingRequest) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
}

/**
 * Starts a NEW server draft from an old listing's answers. Photos, floor plans,
 * video and documents stay with the old listing; the old listing is left as it
 * was. A draft that could not be filled is deleted, so nobody finds a
 * half-made one in their list.
 */
export async function startPostAgain(listingId: string, api: PostAgainApi): Promise<string> {
  const copy = fromOwnedListing(await api.getOwn(listingId));
  const started = await api.start(startRequest(copy));
  try {
    // Nothing has been sent for this draft yet, so the whole text goes with it.
    await api.update(started.id, savePatch(copy, {}));
  } catch (cause) {
    await Promise.resolve(api.remove(started.id)).catch(() => undefined);
    throw cause;
  }
  return started.id;
}

/** What the wizard shows above a draft started by Post again. */
export interface PostAgainNotice {
  listingCode: string;
  /** What our team wrote when it took the old listing down; empty when none was recorded. */
  reason: string;
}

const LISTING_CODE = /^PROP-\d{4}-\d+$/;
const MAX_REASON = 1000;

/** The notice from the screen's link parameters, which anybody can type: a code that is not a listing code shows nothing. */
export function readPostAgainNotice(code: unknown, reason: unknown): PostAgainNotice | null {
  if (typeof code !== 'string' || !LISTING_CODE.test(code)) return null;
  return {
    listingCode: code,
    reason: typeof reason === 'string' ? reason.slice(0, MAX_REASON) : '',
  };
}

/**
 * Said beside "Post again", before the tap. A taken-down listing makes the
 * poster's next listings wait for a check for 30 days (the API's rule); the
 * photos are not copied.
 */
export function postAgainNote(status: string): string {
  const photos =
    'Starts a new listing with these answers. The photos stay with this one, so add them again.';
  return status === 'rejected'
    ? `${photos} For 30 days after a take-down, a new listing is checked by our team before it goes live.`
    : photos;
}
