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
