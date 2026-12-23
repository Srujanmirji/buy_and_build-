import { useEffect, useSyncExternalStore } from 'react';
import { fetchNotifications } from '../api/notifications.api';
import { useSession } from './session.store';

/**
 * How many notifications the signed-in account has not read, shared by the
 * site's account links, the account menu and the inbox, so marking one read updates the count at once.
 * Null when unknown (signed out, loading, or the read failed): no count shown.
 */
interface UnreadState {
  userId: string | null;
  count: number | null;
}

const EMPTY: UnreadState = { userId: null, count: null };
let state: UnreadState = EMPTY;
const listeners = new Set<() => void>();

function setState(next: UnreadState): void {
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
  if (state.userId === userId) return;
  setState({ userId, count: null });
  await refresh(userId);
}

/**
 * The count being read. Every place that shows it asks on return to the tab, and
 * one request serves all. Cleared when the inbox learns a newer count, so a slow
 * answer cannot put the old one back.
 */
let inFlight: { userId: string } | null = null;

async function refresh(userId: string): Promise<void> {
  if (inFlight?.userId === userId) return;
  const request = { userId };
  inFlight = request;
  try {
    const { unreadCount } = await fetchNotifications(1, 1);
    if (inFlight === request && state.userId === userId) setState({ userId, count: unreadCount });
  } catch {
    // No count is better than a wrong one; the inbox still loads on its own.
  } finally {
    if (inFlight === request) inFlight = null;
  }
}

/** The signed-in account's unread count, or null when it is not known. */
export function useUnreadNotifications(): number | null {
  const userId = useSession()?.user.id ?? null;
  const snapshot = useSyncExternalStore(subscribe, () => state, () => EMPTY);

  useEffect(() => {
    void ensureLoaded(userId);
    if (userId === null) return;
    // New notifications arrive while the tab sits in the background: recount on return.
    const onVisible = () => {
      if (document.visibilityState !== 'hidden') void refresh(userId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [userId]);

  return snapshot.userId === userId ? snapshot.count : null;
}

/** What the inbox learned from the server, or after marking some read. */
export function setUnreadNotifications(userId: string, count: number): void {
  inFlight = null;
  setState({ userId, count: Math.max(0, count) });
}

/** One notification read: counted from the latest value, so quick clicks each count. */
export function decrementUnreadNotifications(userId: string): void {
  if (state.userId !== userId || state.count === null) return;
  inFlight = null;
  setState({ userId, count: Math.max(0, state.count - 1) });
}

export function resetUnreadNotificationsForTests(): void {
  state = EMPTY;
  inFlight = null;
}
