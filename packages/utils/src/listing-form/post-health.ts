import type { Listing } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { healthOf, type ListingHealth } from './listing-health.ts';
import { LAND_TYPES, type StrengthStep } from './listing-strength.ts';
import { areaSqft, type OwnerListingDraft } from './post-property.ts';

/**
 * How strong a listing just posted is, by the same rules as the owner's list.
 * Worked out from the form: the server's answer to posting carries no
 * completeness, and its photos are counted as they went up.
 */
export function postedHealth(draft: OwnerListingDraft, photoCount: number): ListingHealth {
  const isRent = draft.purpose === 'rent';
  return healthOf({
    isRent,
    isPlot: LAND_TYPES.has(draft.propertyType),
    asksBedrooms: draft.category === 'residential',
    photoCount,
    hasType: draft.propertyType !== '',
    hasLocation: /^[1-9]\d{5}$/.test(draft.pincode) && draft.locality.trim() !== '',
    // Posting needs a price or a rent; a PG's comes from its rooms.
    hasPrice: true,
    // A PG is not asked its area.
    hasArea: draft.propertyType === 'pg' || areaSqft(draft, draft.area) !== undefined,
    hasBedrooms: draft.bedrooms !== '',
    hasFurnishing: draft.furnishing !== '',
    hasDeposit: parseRupeesToPaise(draft.deposit) !== null,
    hasAvailableFrom: draft.availableFrom !== '',
    hasPossession: draft.possession !== '',
    descriptionLength: draft.description.trim().length,
  });
}

/**
 * At most three things to do next, each fixed from the owner's listings: the
 * strength tips (photos, then details), then the Verified badge until it is
 * earned. The badge proves ownership, so an agent's or builder's listing
 * (the ones that wait for review) is not offered it.
 */
export function nextActions(
  health: ListingHealth,
  listing: Pick<Listing, 'isVerified' | 'status'>,
): Array<{ text: string; label: string; step?: StrengthStep }> {
  const tips = health.tips.map((tip) => ({
    text: tip.text,
    label: tip.fix === 'photos' ? 'Add photos' : 'Add details',
    step: tip.step,
  }));
  const verify =
    listing.isVerified || listing.status === 'pending_review'
      ? []
      : [{ text: 'Upload a document showing you own it, such as a sale deed or tax receipt. Only our team sees it.', label: 'Get verified' }];
  return [...tips, ...verify].slice(0, 3);
}

/** Where an owner edits a posted listing; `step` opens the form on the step that asks for it. */
export function editListingPath(listingId: string, step?: StrengthStep): string {
  const path = `/properties/edit/${encodeURIComponent(listingId)}`;
  return step && step !== 'basics' ? `${path}?step=${step}` : path;
}

/** "One photo did not upload." / "2 photos, one floor plan and the video did not upload." Empty when nothing failed. */
export function notUploaded(failed: {
  photos: number;
  floorPlans: number;
  media: readonly ('video' | 'voice-over')[];
}): string {
  const { photos, floorPlans: plans, media } = failed;
  const parts = [
    photos === 0 ? '' : photos === 1 ? 'One photo' : `${photos} photos`,
    plans === 0 ? '' : plans === 1 ? 'one floor plan' : `${plans} floor plans`,
    ...media.map((item) => (item === 'video' ? 'the video' : 'the voice-over')),
  ].filter(Boolean);
  if (parts.length === 0) return '';
  const named = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
  return `${named.charAt(0).toUpperCase()}${named.slice(1)} did not upload.`;
}
