import { getSession } from '../../shared/stores/session.store';
import { EMPTY_REQUIREMENT_DRAFT, type RequirementDraft } from './requirement-form';

/**
 * A new requirement not yet posted, so a refresh does not lose it. Kept for
 * this tab only, and it has no phone number field. One typed while signed in
 * is that account's: anyone else, or nobody, finds it removed.
 */
const KEY = 'buybuild_requirement_draft_v1';

const kindOf = (value: unknown) => (Array.isArray(value) ? 'array' : typeof value);

export function loadRequirementDraft(): RequirementDraft | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as {
      owner: string | null;
      draft: Record<string, unknown>;
    } | null;
    if (!stored) return null;
    if (stored.owner !== null && stored.owner !== getSession()?.user.id) {
      clearRequirementDraft();
      return null;
    }
    // Storage can be edited by hand: an answer of the wrong shape is left out.
    const answers = Object.entries(EMPTY_REQUIREMENT_DRAFT).map(([key, empty]) => {
      const value = stored.draft[key];
      return [key, empty === null || kindOf(value) === kindOf(empty) ? (value ?? empty) : empty];
    });
    return Object.fromEntries(answers) as RequirementDraft;
  } catch {
    return null;
  }
}

export function saveRequirementDraft(draft: RequirementDraft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ owner: getSession()?.user.id ?? null, draft }));
  } catch {
    // A browser that cannot store it keeps the form on screen all the same.
  }
}

export function clearRequirementDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
