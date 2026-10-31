import type { Listing } from '@buybuild/contracts/types';

export interface AccountAction {
  key: string;
  text: string;
  to: string;
  /** Something wrong, rather than something worth doing. */
  isUrgent: boolean;
}

/** Enough to act on in one sitting; the rest are on their own pages. */
const MAX_ACTIONS = 4;

/**
 * What needs the owner's attention, most pressing first: a listing taken down
 * or paused before an unfinished profile, before a badge they could earn.
 * Only what they can act on — nothing is listed that needs our team instead.
 */
export function accountActions(listings: readonly Listing[], isOnboarded: boolean): AccountAction[] {
  const takenDown = listings
    .filter((listing) => listing.status === 'rejected')
    .map((listing) => ({
      key: `rejected-${listing.id}`,
      text: listing.reviewerFeedback
        ? `“${listing.title}” was taken down: ${listing.reviewerFeedback}`
        : `“${listing.title}” was taken down.`,
      to: '/account/listings',
      isUrgent: true,
    }));

  const paused = listings
    .filter((listing) => listing.status === 'paused')
    .map((listing) => ({
      key: `paused-${listing.id}`,
      text: `“${listing.title}” is paused while our team checks it.`,
      to: '/account/listings',
      isUrgent: true,
    }));

  const profile = isOnboarded
    ? []
    : [
        {
          key: 'profile',
          text: 'Add your name and address, so owners know who is calling and orders reach you.',
          to: `/auth?mode=onboarding&redirect=${encodeURIComponent('/account')}`,
          isUrgent: false,
        },
      ];

  const unverified = listings
    .filter((listing) => listing.status === 'published' && !listing.isVerified)
    .map((listing) => ({
      key: `verify-${listing.id}`,
      text: `Upload proof of ownership for “${listing.title}” to earn the Verified badge.`,
      to: '/account/listings',
      isUrgent: false,
    }));

  return [...takenDown, ...paused, ...profile, ...unverified].slice(0, MAX_ACTIONS);
}
