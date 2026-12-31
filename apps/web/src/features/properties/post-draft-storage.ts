import { EMPTY_DRAFT, restoreDraft, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

const DRAFT_KEY = 'buybuild_owner_listing_draft_v1';
/** The answers here that are newer than the server draft, by name. Beside the draft, not in it: restoreDraft drops what it does not know. */
const UNSENT_KEY = 'buybuild_owner_listing_unsent_v1';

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

/** The answers changed here and not yet saved to the account. An older version stored only "1": then all of them count. */
export function loadUnsent(): string[] {
  try {
    const raw = localStorage.getItem(UNSENT_KEY);
    if (raw === null) return [];
    const known = Object.keys(EMPTY_DRAFT);
    const stored: unknown = JSON.parse(raw);
    return Array.isArray(stored) ? known.filter((key) => stored.includes(key)) : known;
  } catch {
    return [];
  }
}

export function saveUnsent(names: Iterable<string>): void {
  const list = [...names];
  try {
    if (list.length > 0) localStorage.setItem(UNSENT_KEY, JSON.stringify(list));
    else localStorage.removeItem(UNSENT_KEY);
  } catch {
    // A browser that cannot store the names cannot store the answers either.
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear in a browser that never stored it.
  }
  saveUnsent([]);
}
