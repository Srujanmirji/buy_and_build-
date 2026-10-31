import type { PublicListing } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { suggestedTitle, type OwnerListingDraft } from './post-property';

/** Long enough to say something a title cannot. */
const MIN_DESCRIPTION = 60;

interface Check {
  isDone: boolean;
  weight: number;
  tip: string;
}

/**
 * How complete a listing is, and the next things worth adding, in the order
 * they matter to a buyer. Only checks what the form asks; nothing is scored
 * that the owner cannot change.
 */
export function listingStrength(
  draft: OwnerListingDraft,
  photoCount: number,
): { percent: number; tips: string[] } {
  const isPlot = draft.category === 'plot';
  const isRent = draft.purpose === 'rent';
  const has = (value: string) => value.trim() !== '';

  const checks: Check[] = [
    { isDone: photoCount >= 1, weight: 20, tip: 'Add a photo — buyers scroll past listings without one.' },
    { isDone: photoCount >= 3, weight: 10, tip: 'Add at least 3 photos so buyers can see each room.' },
    { isDone: has(draft.propertyType), weight: 5, tip: 'Choose what kind of property it is.' },
    { isDone: has(draft.pincode) && has(draft.locality), weight: 10, tip: 'Add the pincode and locality.' },
    { isDone: parseRupeesToPaise(draft.price) !== null, weight: 10, tip: `Add the ${isRent ? 'monthly rent' : 'asking price'}.` },
    { isDone: has(draft.area), weight: 10, tip: `Add the ${isPlot ? 'plot' : 'built-up'} area.` },
    ...(isPlot
      ? []
      : [
          { isDone: has(draft.bedrooms), weight: 5, tip: 'Say how many bedrooms it has.' },
          { isDone: has(draft.furnishing), weight: 5, tip: 'Say whether it is furnished.' },
        ]),
    ...(isRent
      ? [
          { isDone: has(draft.deposit), weight: 5, tip: 'Add the security deposit.' },
          { isDone: has(draft.availableFrom), weight: 5, tip: 'Say when it is free to move in.' },
        ]
      : [{ isDone: has(draft.possession), weight: 5, tip: 'Say whether it is ready to move in.' }]),
    {
      isDone: draft.description.trim().length >= MIN_DESCRIPTION,
      weight: 15,
      tip: 'Describe it in a few lines: light, neighbours, what is nearby.',
    },
  ];

  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const done = checks.filter((check) => check.isDone).reduce((sum, check) => sum + check.weight, 0);
  return {
    percent: Math.round((done / total) * 100),
    tips: checks.filter((check) => !check.isDone).slice(0, 2).map((check) => check.tip),
  };
}

function wholeNumber(value: string): number | null {
  const number = Number(value.replace(/,/g, ''));
  return value.trim() !== '' && Number.isFinite(number) ? Math.round(number) : null;
}

/** The draft as a listing card, for the live preview beside the form. */
export function previewListing(draft: OwnerListingDraft, coverUrl: string | null): PublicListing {
  const isPlot = draft.category === 'plot';
  const pricePaise = parseRupeesToPaise(draft.price);
  const area = wholeNumber(draft.area);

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
    availableFrom: draft.availableFrom || null,
    coverImageUrl: coverUrl,
    isVerified: false,
    isAvailable: true,
    publishedAt: null,
  };
}
