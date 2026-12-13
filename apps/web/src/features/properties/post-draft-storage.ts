import { EMPTY_DRAFT, restoreDraft, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

const DRAFT_KEY = 'buybuild_owner_listing_draft_v1';

/**
 * The unfinished form, in this browser only. Photos are not kept: a file
 * picked once cannot be stored, so the last step says to pick them again.
 */
export function loadDraft(): OwnerListingDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return restoreDraft(raw ? JSON.parse(raw) : null);
  } catch {
    return EMPTY_DRAFT;
  }
}

/** False when the browser refused: private mode, or storage full. */
export function saveDraft(draft: OwnerListingDraft): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear in a browser that never stored it.
  }
}
