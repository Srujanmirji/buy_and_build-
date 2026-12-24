const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;

/** Midnight counted in UTC, so a clock change never makes a day 23 hours long. */
const dayNumber = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;

/** How many midnights ago, on the phone's own calendar. Null for a broken date. */
export function daysAgo(iso: string, now: Date): number | null {
  const then = new Date(iso);
  return Number.isNaN(then.getTime()) ? null : dayNumber(now) - dayNumber(then);
}

/** "21 December", with the year once it is not this one. By hand, as in `dates.ts`. */
export function dayMonth(iso: string, now: Date): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const day = `${then.getDate()} ${MONTHS[then.getMonth()]}`;
  return then.getFullYear() === now.getFullYear() ? day : `${day} ${then.getFullYear()}`;
}

/** "Today", "Yesterday", "2 days ago" for a week, then the date. */
export function dayWords(iso: string, now: Date): string {
  const days = daysAgo(iso, now);
  if (days === null) return '';
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return days < WEEK_DAYS ? `${days} days ago` : dayMonth(iso, now);
}

/** Whether `dayWords` still counts in days: the "This week" part of a list. */
export function isThisWeek(iso: string, now: Date): boolean {
  const days = daysAgo(iso, now);
  return days !== null && days < WEEK_DAYS;
}
