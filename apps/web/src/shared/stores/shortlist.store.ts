import { useEffect, useSyncExternalStore } from 'react';
import { fetchShortlist, saveListing, unsaveListing } from '../api/shortlist.api';
import { useSession } from './session.store';

/**
 * Which listings the signed-in buyer has saved, shared by every save button
 * on the page so they all agree.
 *
 * Held in memory, not localStorage: the list belongs to the account, lives on
 * the server, and is read once per signed-in user. A different user signing in
 * on the same browser starts from their own list.
 */
export interface ShortlistState {
  userId: string | null;
  codes: ReadonlySet<string>;
  status: 'idle' | 'loading' | 'ready' | 'error';
}

const EMPTY: ShortlistState = { userId: null, codes: new Set(), status: 'idle' };

let state: ShortlistState = EMPTY;
const listeners = new Set<() => void>();

function setState(next: ShortlistState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function ensureLoaded(userId: string | null): Promise<void> {
  if (userId === null) {
    if (state !== EMPTY) setState(EMPTY);
    return;
  }
  if (state.userId === userId && state.status !== 'idle') return;

  setState({ userId, codes: new Set(), status: 'loading' });
  try {
    const { items } = await fetchShortlist();
    // Someone else may have signed in while this was in flight.
    if (state.userId !== userId) return;
    // ponytail: a heart clicked while this load is in flight is overwritten by
    // it; the server still has the save. Track pending changes if that bites.
    setState({ userId, codes: new Set(items.map((item) => item.listingCode)), status: 'ready' });
  } catch {
    // Hearts show unsaved; saving still works and fills the list in as it goes.
    if (state.userId === userId) setState({ ...state, status: 'error' });
  }
}

/** The signed-in buyer's saved codes. Empty when signed out or on the server. */
export function useShortlist(): ShortlistState {
  const userId = useSession()?.user.id ?? null;
  const snapshot = useSyncExternalStore(subscribe, () => state, () => EMPTY);

  useEffect(() => {
    void ensureLoaded(userId);
  }, [userId]);

  return snapshot.userId === userId ? snapshot : EMPTY;
}

function withCode(codes: ReadonlySet<string>, code: string, isSaved: boolean): ReadonlySet<string> {
  const next = new Set(codes);
  if (isSaved) next.add(code);
  else next.delete(code);
  return next;
}

/**
 * Saves or unsaves at once, then tells the server. If the server says no, the
 * heart goes back and the error is thrown for the caller to show.
 */
export async function setSaved(listingCode: string, isSaved: boolean): Promise<void> {
  setState({ ...state, codes: withCode(state.codes, listingCode, isSaved) });
  try {
    await (isSaved ? saveListing(listingCode) : unsaveListing(listingCode));
  } catch (error) {
    setState({ ...state, codes: withCode(state.codes, listingCode, !isSaved) });
    throw error;
  }
}

/** For tests: forget everything between cases. */
export function resetShortlistForTests(): void {
  setState(EMPTY);
}
