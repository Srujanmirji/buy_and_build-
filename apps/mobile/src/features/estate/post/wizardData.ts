import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import {
  deleteListing,
  getOwnListing,
  listMyListings,
  publishListingDraft,
  startListingDraft,
  updateListing,
  uploadListingVideo,
} from '../estate.client';
import { pickDraft } from './draftFlow';
import { canEdit, openForEdit, type EditSession } from './editFlow';
import type { PublishApi } from './publishFlow';
import { withKeptCode } from './referralCode';

export const API: PublishApi = {
  start: startListingDraft,
  update: updateListing,
  remove: deleteListing,
  publish: publishListingDraft,
  listMine: listMyListings,
  uploadVideo: uploadListingVideo,
};

/** An edit is saved to the posted listing itself, and the server's answer says whether it went back to review. */
export const EDIT_API = { update: updateListing };

/** The draft asked for (or else the account's newest) as the form holds it, or null to start a new one; missing when the one asked for is gone. */
export async function loadSavedDraft(wantedId?: string): Promise<{ saved: OwnerListingDraft | null; isMissing: boolean }> {
  const listings = await listMyListings();
  const id = pickDraft(listings, wantedId);
  const owned = id ? await getOwnListing(id) : null;
  // Posted in the meantime (here or elsewhere): start a new one instead.
  const saved = owned?.status === 'draft' ? withKeptCode(fromOwnedListing(owned), listings) : null;
  return { saved, isMissing: Boolean(wantedId) && saved?.serverId !== wantedId };
}

/** A posted listing opened for editing; a draft is finished in the wizard instead, and a taken-down one is posted again. */
export async function loadForEdit(id: string): Promise<{ kind: 'edit'; session: EditSession; status: string; listingCode: string } | { kind: 'draft' }> {
  const owned = await getOwnListing(id);
  if (owned.status === 'draft') return { kind: 'draft' };
  if (!canEdit(owned.status)) throw new Error('A taken-down or archived listing cannot be edited. Post it again from My listings.');
  return { kind: 'edit', session: openForEdit(owned), status: owned.status, listingCode: owned.listing.listingCode };
}
