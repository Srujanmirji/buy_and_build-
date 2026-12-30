/**
 * The new business listing as typed, kept on this phone until it is sent, so
 * closing the app does not lose it. `listingDraft.ts` hands this the secure
 * store (the one store the app ships); the tests hand it a Map.
 */
import type { SecureBackend } from '../../lib/tokenStore.ts';
import type { BusinessDraft } from './businessForm.ts';

const TEXT = [
  'businessName',
  'category',
  'about',
  'locality',
  'city',
  'pincode',
  'experienceYears',
  'projectsCompleted',
] as const;

/** What the phone held, when it is this account's and whole. Anything else is no draft. */
function parseDraft(held: string | null, userId: string): BusinessDraft | null {
  try {
    const value = JSON.parse(held || 'null') as {
      userId?: unknown;
      draft?: Record<string, unknown>;
    } | null;
    if (value?.userId !== userId || !value.draft) return null;
    const draft = value.draft;
    const also: unknown = draft.alsoCategories ?? [];
    const isWhole =
      TEXT.every((key) => typeof draft[key] === 'string') &&
      Array.isArray(also) &&
      also.every((slug) => typeof slug === 'string');
    return isWhole ? (draft as unknown as BusinessDraft) : null;
  } catch {
    return null;
  }
}

export function createListingDraftStore(backend: SecureBackend, key: string) {
  // One write at a time, so a clear is never undone by a keystroke still being saved.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work, work);
    last = done;
    return done;
  };

  return {
    read: (userId: string) =>
      inTurn(async () => parseDraft(await backend.getItemAsync(key).catch(() => null), userId)),
    save: (userId: string, draft: BusinessDraft) =>
      inTurn(() => backend.setItemAsync(key, JSON.stringify({ userId, draft }))),
    // A phone that will not delete can often still overwrite, as with the session token.
    clear: () =>
      inTurn(() => backend.deleteItemAsync(key).catch(() => backend.setItemAsync(key, ''))),
  };
}
