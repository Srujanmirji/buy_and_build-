/**
 * A form as typed, kept on this phone until it is sent, so closing the app does
 * not lose it. The caller hands this the secure store (the one store the app
 * ships); the tests hand it a Map.
 */
import type { SecureBackend } from './tokenStore.ts';

/** `isWhole` says whether what the phone held is still a draft the form can show. */
export function createDraftStore<Draft>(
  backend: SecureBackend,
  key: string,
  isWhole: (draft: Record<string, unknown>) => boolean,
) {
  /** What the phone held, when it is this account's and whole. Anything else is no draft. */
  const parse = (held: string | null, userId: string): Draft | null => {
    try {
      const value = JSON.parse(held || 'null') as {
        userId?: unknown;
        draft?: Record<string, unknown>;
      } | null;
      if (value?.userId !== userId || !value.draft) return null;
      return isWhole(value.draft) ? (value.draft as Draft) : null;
    } catch {
      return null;
    }
  };

  // One write at a time, so a clear is never undone by a keystroke still being saved.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work, work);
    last = done;
    return done;
  };

  return {
    read: (userId: string) =>
      inTurn(async () => parse(await backend.getItemAsync(key).catch(() => null), userId)),
    save: (userId: string, draft: Draft) =>
      inTurn(() => backend.setItemAsync(key, JSON.stringify({ userId, draft }))),
    // A phone that will not delete can often still overwrite, as with the session token.
    clear: () =>
      inTurn(() => backend.deleteItemAsync(key).catch(() => backend.setItemAsync(key, ''))),
  };
}
