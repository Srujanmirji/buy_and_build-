import type { PublicListing } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { strengthOf } from '@buybuild/utils/listing-form/listing-strength';
import { areaSqft, suggestedTitle, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/**
 * How complete the draft is, and the next two things worth adding. The rules
 * live in `strengthOf`, shared with the owner's own list.
 */
export function listingStrength(
  draft: OwnerListingDraft,
  photoCount: number,
): { percent: number; tips: string[] } {
  const has = (value: string) => value.trim() !== '';
  const { percent, tips } = strengthOf({
    isRent: draft.purpose === 'rent',
    isPlot: draft.category === 'plot',
    asksBedrooms: draft.category === 'residential',
    photoCount,
    hasType: has(draft.propertyType),
    hasLocation: has(draft.pincode) && has(draft.locality),
    hasPrice: parseRupeesToPaise(draft.price) !== null,
    hasArea: has(draft.area),
    hasBedrooms: has(draft.bedrooms),
    hasFurnishing: has(draft.furnishing),
    hasDeposit: has(draft.deposit),
    hasAvailableFrom: has(draft.availableFrom),
    hasPossession: has(draft.possession),
    descriptionLength: draft.description.trim().length,
  });
  return { percent, tips: tips.slice(0, 2).map((tip) => tip.text) };
}

function wholeNumber(value: string): number | null {
  const number = Number(value.replace(/,/g, ''));
  return value.trim() !== '' && Number.isFinite(number) ? Math.round(number) : null;
}

/** The draft as a listing card, for the live preview beside the form. */
export function previewListing(draft: OwnerListingDraft, coverUrl: string | null): PublicListing {
  const isPlot = draft.category === 'plot';
  const isPg = draft.propertyType === 'pg';
  // A PG is priced per bed: the card shows its cheapest, as search will.
  const bedRents = draft.pgRooms.flatMap((room) => parseRupeesToPaise(room.rent) ?? []);
  const pricePaise = isPg ? (bedRents.length ? Math.min(...bedRents) : null) : parseRupeesToPaise(draft.price);
  // In sq ft, as the listing will show it, whatever unit it was typed in.
  const area = areaSqft(draft, draft.area) ?? null;

  return {
    id: 'preview',
    listingCode: 'preview',
    title: draft.title.trim() || suggestedTitle(draft),
    purpose: draft.purpose,
    propertyType: draft.propertyType || (isPlot ? 'plot' : 'apartment'),
    localityPublic: draft.locality.trim() || 'Your locality',
    city: draft.city || 'Your city',
    state: draft.state,
    bedrooms: isPlot ? null : wholeNumber(draft.bedrooms),
    builtUpAreaSqft: isPlot ? null : area,
    plotAreaSqft: isPlot ? area : null,
    furnishing: draft.furnishing || null,
    salePricePaise: draft.purpose === 'sale' ? pricePaise : null,
    monthlyRentPaise: draft.purpose === 'rent' ? pricePaise : null,
    securityDepositPaise: parseRupeesToPaise(draft.deposit),
    pgFor: isPg && draft.pgFor ? draft.pgFor : undefined,
    availableFrom: draft.availableFrom || null,
    coverImageUrl: coverUrl,
    isVerified: false,
    isAvailable: true,
    publishedAt: null,
  };
}
