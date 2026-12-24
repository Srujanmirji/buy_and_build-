const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "1 Sep 2026", in the phone's own time zone.
 *
 * By hand, for the same reason `formatINR` is: an engine without full
 * locale data does not fail on `toLocaleDateString('en-IN')`, it quietly
 * prints a different format. Null for no date or a broken one, rather than
 * 1 Jan 1970.
 *
 * One copy: property pages, order history and anything else that shows a
 * date use this, so they cannot drift into three formats.
 */
export function formatShortDate(iso: string | null | undefined): string | null {
  if (iso == null) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** "Member since Oct 2026", by hand like the rest; null for no date or a broken one. */
export function formatMemberSince(iso: string | null | undefined): string | null {
  if (iso == null) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `Member since ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS_FROM_DAYS = 7;
const DATE_FROM_DAYS = 60;

/**
 * How long ago a listing went live, as cards say it: "today", "2 days ago",
 * "1 week ago", then the date once it is old enough that weeks stop helping.
 * Days are calendar days on this phone: 11 pm last night is "yesterday" at 10 am.
 * `now` is passed in so the words can be tested.
 */
export function postedAgo(iso: string | null | undefined, now: Date): string | null {
  if (iso == null) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Rounded, because a day the clocks change on is not exactly 24 hours.
  const days = Math.round((midnight(now) - midnight(then)) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < WEEKS_FROM_DAYS) return `${days} days ago`;
  if (days < WEEKS_FROM_DAYS * 2) return '1 week ago';
  if (days < DATE_FROM_DAYS) return `${Math.floor(days / WEEKS_FROM_DAYS)} weeks ago`;
  return formatShortDate(iso);
}
