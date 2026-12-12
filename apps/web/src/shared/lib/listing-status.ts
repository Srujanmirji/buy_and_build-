/** What each listing status reads as to its owner, in the order the owner cares about. Admins see the same words. */
export const LISTING_STATUS: Record<string, { label: string; style: string }> = {
  published: { label: 'Live', style: 'bg-emerald-100 text-emerald-800' },
  pending_review: { label: 'Waiting for approval', style: 'bg-amber-100 text-amber-900' },
  draft: { label: 'Draft, not published', style: 'bg-slate-200 text-slate-700' },
  paused: { label: 'Paused', style: 'bg-slate-200 text-slate-700' },
  under_review: { label: 'Hidden for a check', style: 'bg-amber-100 text-amber-900' },
  unavailable: { label: 'Sold or rented', style: 'bg-slate-200 text-slate-700' },
  rejected: { label: 'Taken down', style: 'bg-rose-100 text-rose-800' },
  expired: { label: 'Expired', style: 'bg-rose-100 text-rose-800' },
  archived: { label: 'Archived', style: 'bg-slate-200 text-slate-700' },
};

/** The server's reminder window: a live listing is asked about in its last week. */
const NOTICE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether the owner should renew: `expired` once it has left search, `due` in
 * the last seven days of a live listing, otherwise null. Only a live listing
 * has an `expiresAt`; paused, sold and draft ones never expire.
 */
export function renewalDue(
  listing: { status: string; expiresAt?: string | null },
  now: Date = new Date(),
): 'expired' | 'due' | null {
  if (listing.status === 'expired') return 'expired';
  if (listing.status !== 'published' || !listing.expiresAt) return null;
  return new Date(listing.expiresAt).getTime() - now.getTime() <= NOTICE_MS ? 'due' : null;
}
