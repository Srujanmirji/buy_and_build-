import { dayMonth } from '../../lib/dayWords.ts';

export interface AccountBlock {
  /** "Since 22 December 2026", or '' for a date that cannot be read. */
  since: string;
  /** Our team's own words, or ''. */
  reason: string;
}

/**
 * Whether our team has blocked this account, from the session's or the
 * profile's own fields. The server refuses what a block covers
 * (blocked-write-guard.ts); this only says so before a form is filled in.
 */
export function accountBlock(
  account: { blockedAt?: string | null; blockedReason?: string | null } | null | undefined,
): AccountBlock | null {
  if (!account?.blockedAt) return null;
  // A "now" long ago, so the year is always said.
  const day = dayMonth(account.blockedAt, new Date(0));
  return { since: day && `Since ${day}`, reason: account.blockedReason?.trim() ?? '' };
}
