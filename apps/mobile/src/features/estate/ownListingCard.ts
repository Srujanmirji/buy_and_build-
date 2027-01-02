import type { AgentApplicationStatus, Listing } from '@buybuild/contracts/types';
import { isRegisteredProfessional } from '../professional/applicationState.ts';
import { actionLabel, expiryNote, listingActions, type ListingAction } from './myListings.ts';
import type { DraftStep } from './post/draftFlow.ts';
import { canEdit, canPostAgain } from './post/editFlow.ts';

/** One listing's card on My listings: its one button, the rest of its actions, and what it says. */

export type CardAction = ListingAction | 'edit' | 'post_again' | 'continue' | 'papers';

export interface OwnListingCard {
  /** The button on the card, or null when the listing needs nothing from its owner. */
  primary: CardAction | null;
  /** Everything else, Delete last. */
  menu: CardAction[];
  note: string | null;
  /** Our team's mark on the listing, or that a listing still open to edits has none. */
  verified: string | null;
  canAddPhotos: boolean;
}

/** The actions that are the card's button when the listing offers them. */
const URGED: ReadonlySet<CardAction> = new Set([
  'continue',
  'keep_live',
  'resume',
  'renew',
  'post_again',
]);

const NOTES: Partial<Record<Listing['status'], string>> = {
  paused: 'Hidden from buyers',
  draft: 'Buyers cannot see this',
};

/** What a card is worked out from. */
type CardListing = Pick<
  Listing,
  'status' | 'expiresAt' | 'coverImageUrl' | 'completeness' | 'isVerified'
>;

export function ownListingCard(listing: CardListing, now = new Date()): OwnListingCard {
  const { status, completeness, coverImageUrl, isVerified } = listing;
  const actions: CardAction[] = [
    ...(status === 'draft' ? (['continue'] as const) : []),
    ...(canEdit(status) ? (['edit'] as const) : []),
    ...(canEdit(status) && !isVerified ? (['papers'] as const) : []),
    ...(canPostAgain(status) ? (['post_again'] as const) : []),
    ...listingActions(listing, now),
  ];
  const primary = actions.find((action) => URGED.has(action)) ?? null;
  const hasNoPhotos = completeness ? completeness.photoCount === 0 : !coverImageUrl;
  return {
    primary,
    menu: actions.filter((action) => action !== primary),
    note: expiryNote(listing, now) ?? NOTES[status] ?? null,
    verified: isVerified ? 'Verified by Buy N Build' : canEdit(status) ? 'Not verified' : null,
    // A sold or rented home has no buyers left to show them to; a draft is carried on instead.
    canAddPhotos: hasNoPhotos && canEdit(status) && status !== 'unavailable',
  };
}

/** The mark is an owner's: an agent or builder is never called verified, nor anyone until that is known. */
export function shownVerified(
  verified: string | null,
  /** Undefined until the account's application is read; null when it has none. */
  application: AgentApplicationStatus | null | undefined,
  accountRole?: string | null,
): string | null {
  const isOwner = application !== undefined && !isRegisteredProfessional(application, accountRole);
  return isOwner ? verified : null;
}

export interface CardControls {
  /** The card's one button: the urged action, or Manage, which opens the actions sheet. */
  button: CardAction | 'manage';
  /** A tap on the card itself: the page buyers see, or the sheet. A taken-down card has its Delete link instead. */
  tap: 'page' | 'sheet' | 'none';
  /** The sheet offers the page buyers see. */
  canView: boolean;
}

/**
 * Page 2 draws one button on a card. A card whose button is not Manage opens the
 * sheet when tapped, so Delete and the rest stay within reach.
 */
export function cardControls(listing: CardListing, now = new Date()): CardControls {
  const button = ownListingCard(listing, now).primary ?? 'manage';
  if (canPostAgain(listing.status)) return { button, tap: 'none', canView: false };
  // Only these two have a page; a paused one would 404.
  const hasPage = listing.status === 'published' || listing.status === 'unavailable';
  const tap = hasPage && button === 'manage' ? 'page' : 'sheet';
  return { button, tap, canView: hasPage };
}

export function cardActionLabel(action: CardAction, purpose: Listing['purpose']): string {
  if (action === 'continue') return 'Continue';
  if (action === 'edit') return 'Edit listing';
  if (action === 'papers') return 'Add your papers';
  return action === 'post_again' ? 'Post again' : actionLabel(action, purpose);
}

/** The posting form for this listing, at a step when one is wanted. */
export function ownListingHref(id: string, status: Listing['status'], step?: DraftStep) {
  const base =
    status === 'draft'
      ? (`/sell/property?draft=${id}` as const)
      : (`/sell/property?edit=${id}` as const);
  return step ? (`${base}&step=${step}` as const) : base;
}
