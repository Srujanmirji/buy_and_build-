import type { Listing } from '@buybuild/contracts/types';
import { strengthOf, type StrengthFacts, type StrengthTip, LAND_TYPES } from './listing-strength.ts';

const HOME_TYPES = new Set(['apartment', 'villa', 'independent_house', 'duplex', 'penthouse', 'builder_floor', 'serviced_apartment', 'farmhouse', 'other_residential']);

/** Only a listing that can still be improved and is still wanted gets a bar. */
const IMPROVABLE = new Set(['published', 'paused']);

export interface ListingHealth {
  percent: number;
  /** The next things worth adding, at most two. */
  tips: StrengthTip[];
}

/**
 * How complete one of the owner's listings is, from what their own list says
 * is filled in. Null when the list did not say, or the listing is sold, taken
 * down or archived: a bar there would only nag about something finished.
 */
export function listingHealth(listing: Listing): ListingHealth | null {
  const filled = listing.completeness;
  if (!filled || !IMPROVABLE.has(listing.status)) return null;

  const isRent = listing.purpose === 'rent';
  return healthOf({
    isRent,
    isPlot: LAND_TYPES.has(listing.propertyType),
    asksBedrooms: HOME_TYPES.has(listing.propertyType),
    photoCount: filled.photoCount,
    hasType: true,
    hasLocation: Boolean(listing.pincode) && listing.localityPublic.trim() !== '',
    hasPrice: Number(isRent ? listing.monthlyRentPaise : listing.salePricePaise) > 0,
    hasArea: filled.hasArea,
    hasBedrooms: filled.hasBedrooms,
    hasFurnishing: Boolean(listing.furnishing),
    hasDeposit: filled.hasDeposit,
    hasAvailableFrom: filled.hasAvailableFrom,
    hasPossession: filled.hasPossession,
    descriptionLength: filled.descriptionLength,
  });
}

/**
 * The score and next things worth adding, from facts any form or list gives.
 * Shared by the owner's list and the page after posting (PR 6b), so the two agree.
 */
export function healthOf(facts: StrengthFacts): ListingHealth {
  const { percent, tips } = strengthOf(facts);
  // One photo step at a time: "add a photo" and "add three" are the same button.
  const firstPhotoStep = tips.findIndex((tip) => tip.fix === 'photos');
  const distinct = tips.filter((tip, index) => tip.fix !== 'photos' || index === firstPhotoStep);
  return { percent, tips: distinct.slice(0, 2) };
}
