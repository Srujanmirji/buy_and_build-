import { useUnreadNotifications } from '../stores/unread-notifications.store';

/** The largest count that fits the corner of an icon. */
const MAX_SHOWN = 99;

/**
 * The unread notification count, for inside a link to the account: it reads as
 * part of the link's name. Nothing when signed out, unknown or all read.
 */
export function UnreadBadge({ className = '' }: { className?: string }) {
  const unread = useUnreadNotifications();
  if (!unread) return null;

  return (
    <span
      className={`rounded-full bg-amber-400 px-1.5 py-0.5 text-[11px] font-black leading-none text-brand-ink ${className}`}
    >
      <span className="sr-only">, </span>
      {unread > MAX_SHOWN ? `${MAX_SHOWN}+` : unread}
      <span className="sr-only"> unread {unread === 1 ? 'notification' : 'notifications'}</span>
    </span>
  );
}
