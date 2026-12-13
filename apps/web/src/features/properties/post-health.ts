import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { healthOf, type ListingHealth } from '../../shared/lib/listing-health';
import { LAND_TYPES } from '../../shared/lib/listing-strength';
import { areaSqft, type OwnerListingDraft } from './post-property';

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
