import { previewListing } from '@buybuild/utils/listing-form/post-preview';
import { AREA_UNITS, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { groupIndian } from '@/features/ui/numberText';
import { shortType } from '../listingCard';
import { cardHeadline, priceParts } from '../listingDisplay';
import { bedroomsShown, labelOf, plainNumber } from './rowValues';

/** "4 BHK villa", "Office", or who a PG is for. */
function whatItIs(draft: OwnerListingDraft, listing: ReturnType<typeof previewListing>): string {
  if (listing.propertyType === 'pg') return cardHeadline(listing);
  const type = shortType(listing.propertyType);
  if (draft.category !== 'residential' || draft.bedrooms === '') return type.charAt(0).toUpperCase() + type.slice(1);
  return `${bedroomsShown(draft.bedrooms)}${draft.bedrooms === '0' ? '' : ' BHK'} ${type}`;
}

/** The draft as buyers will see it named and priced: the review's card, and "Changes saved". `unit` is drawn small beside the price. */
export function draftCard(draft: OwnerListingDraft): { price: string; unit: string; name: string; city: string } {
  const listing = previewListing(draft, null);
  const { amount, per } = priceParts(listing);
  return {
    price: amount,
    unit: per ? 'a month' : '',
    name: [whatItIs(draft, listing), listing.localityPublic].filter(Boolean).join(', '),
    city: listing.city,
  };
}

/** The property in one line, over its price: "4 BHK villa, 2,850 sq ft, Keshwapur". */
export function draftLine(draft: OwnerListingDraft): string {
  const area = draft.area.trim() ? `${groupIndian(plainNumber(draft.area.trim()))} ${labelOf(AREA_UNITS, draft.areaUnit)}` : '';
  return [draftWhat(draft), area, draft.locality.trim()].filter(Boolean).join(', ');
}

/** "4 BHK villa": what it is, with no price and no place. */
export const draftWhat = (draft: OwnerListingDraft): string => whatItIs(draft, previewListing(draft, null));
