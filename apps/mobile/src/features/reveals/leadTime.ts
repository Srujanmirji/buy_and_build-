import { postedAgo } from '../../lib/dates.ts';

const HOUR_MS = 60 * 60 * 1000;
/** Past this the clock time says more than a count of hours. */
const COUNTED_HOURS = 6;

/** When a buyer asked: "2 hours ago", "Today, 9:15 am", "Yesterday", "5 days ago". */
export function leadTime(iso: string, now: Date): string | null {
  const ago = postedAgo(iso, now);
  if (!ago) return null;
  if (ago !== 'today') return `${ago.charAt(0).toUpperCase()}${ago.slice(1)}`;
  const then = new Date(iso);
  const hours = Math.floor((now.getTime() - then.getTime()) / HOUR_MS);
  if (hours < 1) return 'Just now';
  if (hours < COUNTED_HOURS) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const minutes = String(then.getMinutes()).padStart(2, '0');
  return `Today, ${then.getHours() % 12 || 12}:${minutes} ${then.getHours() < 12 ? 'am' : 'pm'}`;
}
