import type { PublicListing } from '@buybuild/contracts/types';
import type { ContactState } from '../reveals/contactState.ts';

/**
 * The one main action at the foot of a property's page. It takes no phone
 * number, only whether one was given (contact-gating rule).
 */

/** Sold and rented stay readable; paused, expired and gone only have their notice. */
export type ListingStanding = 'live' | 'sold' | 'rented' | 'paused' | 'expired' | 'gone';

export function listingStanding(
  listing: Pick<PublicListing, 'isAvailable' | 'purpose'>,
): ListingStanding {
  if (listing.isAvailable) return 'live';
  return listing.purpose === 'rent' ? 'rented' : 'sold';
}

export type StickyActionChoice =
  | { kind: 'none' }
  | { kind: 'search'; label: 'Search homes' }
  | { kind: 'call'; label: 'Call' }
  | { kind: 'similar'; label: 'See similar homes' }
  | { kind: 'sign_in'; label: 'Contact owner' }
  /** The check for the viewer's own home failed: nothing is offered until it passes. */
  | { kind: 'check_owner'; label: 'Try again' }
  | { kind: 'try'; label: 'Try this number' }
  | { kind: 'reveal'; label: 'Reveal number'; isBusy: boolean };

export function stickyAction(input: {
  standing: ListingStanding;
  isOwn: boolean;
  /** A number was given to this viewer on this page. */
  isRevealed: boolean;
  contact: ContactState;
  /** The code of a refused reveal. */
  errorCode?: string;
  isOwnerUnknown?: boolean;
}): StickyActionChoice {
  if (input.isOwn) return { kind: 'none' };
  // Theirs already, so it can still be called after the home leaves the market.
  if (input.isRevealed) return { kind: 'call', label: 'Call' };
  if (input.standing !== 'live') return { kind: 'search', label: 'Search homes' };
  if (input.isOwnerUnknown) return { kind: 'check_owner', label: 'Try again' };
  if (input.errorCode === 'OWNER_PREFERS_NO_AGENTS')
    return { kind: 'similar', label: 'See similar homes' };
  if (input.contact.kind === 'signed_out') return { kind: 'sign_in', label: 'Contact owner' };
  // An owner with a paid plan gives the number free; only the server knows.
  if (input.contact.kind === 'quota_reached') return { kind: 'try', label: 'Try this number' };
  return { kind: 'reveal', label: 'Reveal number', isBusy: input.contact.kind === 'loading' };
}

/** Whether the contact sheet has something to show when it was asked for from the photos. */
export function canOpenContact(choice: StickyActionChoice): boolean {
  if (choice.kind === 'reveal') return !choice.isBusy;
  return choice.kind !== 'none' && choice.kind !== 'search' && choice.kind !== 'check_owner';
}
