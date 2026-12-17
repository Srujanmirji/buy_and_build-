import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Notification } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../../shared/api/notifications.api';
import { webLinkFor } from '../../../shared/lib/notification-link';
import { useSession } from '../../../shared/stores/session.store';
import {
  decrementUnreadNotifications,
  setUnreadNotifications,
} from '../../../shared/stores/unread-notifications.store';

const PAGE_SIZE = 20;

const BUTTON =
  'min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container';

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * The account's notifications, newest first: saved-search matches, expiry
 * reminders, why a photo was removed, news about saved listings and replies.
 * They used to reach only the mobile app, so a website-only account never saw them.
 */
export function NotificationsInbox() {
  const userId = useSession()?.user.id ?? null;
  const [items, setItems] = useState<Notification[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const shareUnread = useCallback(
    (count: number) => {
      setUnread(count);
      if (userId) setUnreadNotifications(userId, count);
    },
    [userId],
  );

  const load = useCallback(async () => {
    setError('');
    try {
      const first = await fetchNotifications(1, PAGE_SIZE);
      setItems(first.items);
      setPage(1);
      setHasMore(first.hasMore);
      shareUnread(first.unreadCount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your notifications.');
    }
  }, [shareUnread]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    setMoreError('');
    try {
      const next = await fetchNotifications(page + 1, PAGE_SIZE);
      setItems((current) => {
        const seen = new Set((current ?? []).map((item) => item.id));
        return [...(current ?? []), ...next.items.filter((item) => !seen.has(item.id))];
      });
      setPage(page + 1);
      setHasMore(next.hasMore);
      shareUnread(next.unreadCount);
    } catch (cause) {
      setMoreError(cause instanceof Error ? cause.message : 'Could not load older notifications.');
    } finally {
      setIsLoadingMore(false);
    }
  }

  function markRead(item: Notification) {
    if (item.readAt !== null) return;
    setItems((current) =>
      current?.map((each) => (each.id === item.id ? { ...each, readAt: new Date().toISOString() } : each)) ?? null,
    );
    setUnread((count) => Math.max(0, count - 1));
    if (userId) decrementUnreadNotifications(userId);
    // Fire and forget: opening the link never waits on it, and a miss only leaves it unread.
    void markNotificationRead(item.id).catch(() => undefined);
  }

  async function markAllRead() {
    setError('');
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((current) => current?.map((item) => (item.readAt === null ? { ...item, readAt: now } : item)) ?? null);
      shareUnread(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark your notifications as read.');
    }
  }

  return (
    <section aria-labelledby="notifications-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="notifications-heading" className="font-heading font-black text-lg text-on-surface">
          Notifications
        </h2>
        {items !== null && unread > 0 ? (
          <button type="button" onClick={() => void markAllRead()} className={BUTTON}>
            Mark all as read
          </button>
        ) : null}
      </div>

      {error ? (
        <Card>
          <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-4">
            <p className="text-sm font-bold text-error">{error}</p>
            <button type="button" onClick={() => void load()} className={BUTTON}>
              Try again
            </button>
          </div>
        </Card>
      ) : null}

      {items === null ? (
        error ? null : (
          <Card>
            <p role="status" className="text-sm font-bold text-on-surface-variant py-6 text-center">
              Loading your notifications…
            </p>
          </Card>
        )
      ) : items.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center">
            Nothing yet. We tell you here when a saved search has new homes, a listing of yours needs attention, or
            something you saved changes.
          </p>
        </Card>
      ) : (
        <>
          <ul className="space-y-3" data-testid="notifications">
            {items.map((item) => (
              <NotificationRow key={item.id} item={item} onOpen={() => markRead(item)} />
            ))}
          </ul>
          {hasMore ? (
            <div className="flex flex-col items-center gap-2 py-2">
              {moreError ? (
                <p role="alert" className="text-sm font-bold text-error">
                  {moreError}
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => void loadMore()}
                aria-disabled={isLoadingMore}
                className={`${BUTTON} aria-disabled:opacity-60`}
              >
                {isLoadingMore ? 'Loading…' : 'Show older notifications'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function NotificationRow({ item, onOpen }: { item: Notification; onOpen: () => void }) {
  const to = webLinkFor(item.link);
  const isUnread = item.readAt === null;

  return (
    <li>
      <Card padding="none" className={`p-4 ${isUnread ? 'border-l-4 border-l-primary' : ''}`}>
        <article className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="font-heading font-black text-sm text-on-surface">
              {isUnread ? (
                <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                  New
                </span>
              ) : null}
              {item.title}
            </h3>
            <time dateTime={item.createdAt} className="text-xs text-on-surface-variant">
              {when(item.createdAt)}
            </time>
          </div>
          <p className="text-sm text-on-surface-variant break-words">{item.body}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {to ? (
              <Link
                to={to}
                onClick={onOpen}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface no-underline hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
              >
                Open<span className="sr-only">: {item.title}</span>
              </Link>
            ) : null}
            {isUnread ? (
              <button type="button" onClick={onOpen} className={BUTTON}>
                Mark as read<span className="sr-only">: {item.title}</span>
              </button>
            ) : null}
          </div>
        </article>
      </Card>
    </li>
  );
}
