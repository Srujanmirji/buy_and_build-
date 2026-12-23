import type { Listing } from '@buybuild/contracts/types';
import { renewalDue } from '../../shared/lib/listing-status';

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
 * What needs the owner's attention, most pressing first: buyers waiting for a
 * call about their materials, then a listing taken down
 * or hidden for a check, then one they paused, before an unfinished profile, before a badge they could earn.
 * Only what they can act on — nothing is listed that needs our team instead.
 */
export function accountActions(
  listings: readonly Listing[],
  isOnboarded: boolean,
  /** Material enquiries an approved seller has not called back yet. */
  waitingEnquiries = 0,
): AccountAction[] {
  const enquiries =
    waitingEnquiries === 0
      ? []
      : [
          {
            key: 'enquiries',
            text: `${waitingEnquiries} ${waitingEnquiries === 1 ? 'buyer is' : 'buyers are'} waiting for you to call about your materials.`,
            to: '/seller/enquiries?status=new',
            isUrgent: false,
          },
        ];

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

  const hidden = listings
    .filter((listing) => listing.status === 'under_review')
    .map((listing) => ({
      key: `hidden-${listing.id}`,
      text: `“${listing.title}” is hidden while our team checks a report about it.`,
      to: '/account/listings',
      isUrgent: true,
    }));

  // Out of search after 60 days; one press brings it back.
  const expired = listings
    .filter((listing) => listing.status === 'expired')
    .map((listing) => ({
      key: `expired-${listing.id}`,
      text: `“${listing.title}” expired and is out of search. Renew it to bring it back.`,
      to: '/account/listings?status=expired',
      isUrgent: true,
    }));

  // Paused by the owner: theirs to resume, so a reminder rather than an alarm.
  const paused = listings
    .filter((listing) => listing.status === 'paused')
    .map((listing) => ({
      key: `paused-${listing.id}`,
      text: `“${listing.title}” is paused. Buyers cannot find it until you resume it.`,
      to: '/account/listings?status=paused',
      isUrgent: false,
    }));

  // In its last week: asked, not alarmed; nothing is lost yet.
  const dueSoon = listings
    .filter((listing) => renewalDue(listing) === 'due')
    .map((listing) => ({
      key: `renew-${listing.id}`,
      text: `Is “${listing.title}” still available?`,
      to: '/account/listings',
      isUrgent: false,
    }));

  const profile = isOnboarded
    ? []
    : [
        {
          key: 'profile',
          text: 'Add your details, so owners and sellers know who is calling.',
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

  return [...enquiries, ...takenDown, ...hidden, ...expired, ...paused, ...dueSoon, ...profile, ...unverified].slice(0, MAX_ACTIONS);
}
