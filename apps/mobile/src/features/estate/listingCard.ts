import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '../../lib/area.ts';
import { postedAgo } from '../../lib/dates.ts';
import { cardHeadline, priceParts, propertyTypeLabel } from './listingDisplay.ts';

type PropertyType = PublicListing['propertyType'];

/** The design's short words for a home on a card; every other type keeps its full name. */
const SHORT_TYPE: Partial<Record<PropertyType, string>> = {
  apartment: 'flat',
  villa: 'villa',
  independent_house: 'house',
};

export const POSTER: Record<NonNullable<PublicListing['listedBy']>, string> = {
  owner: 'Owner',
  agent: 'Agent',
  builder: 'Builder',
};
export const POSSESSION: Record<NonNullable<PublicListing['possessionStatus']>, string> = {
  ready: 'Ready to move',
  under_construction: 'Under construction',
};

/** The last line of a card: who posted it and when (Search), or whether it is ready (Saved). */
export type CardDetail = 'posted' | 'possession';

/** "₹1.85 Cr", or "₹18,000" with "a month" beside it. */
export function cardPrice(listing: PublicListing): { amount: string; unit: string | null } {
  const { amount, per } = priceParts(listing);
  return { amount, unit: per ? 'a month' : null };
}

/** "villa", "flat", "plot or land": the type inside a sentence. */
export function shortType(type: PropertyType): string {
  return SHORT_TYPE[type] ?? propertyTypeLabel(type).toLowerCase();
}

/** "4 BHK villa, Keshwapur", "Plot or land, Unkal", "PG for women, Vidyanagar". */
export function cardTitle(listing: PublicListing): string {
  const place = listing.localityPublic.trim() || listing.city.trim();
  return [homeName(listing), place].filter(Boolean).join(', ');
}

/** What a rent offers when it is not the whole home; without it a room's rent reads as the flat's. */
const PART_OF_HOME: Partial<Record<NonNullable<PublicListing['occupancy']>, string>> = {
  flatmates: 'Room in',
  sharing: 'Shared',
};

/** "4 BHK villa", "Room in 3 BHK flat", "Plot or land", "PG for women": the home without its place. */
export function homeName(listing: PublicListing): string {
  // A PG's headline is already its short name, and holds no area.
  if (listing.propertyType === 'pg') return cardHeadline(listing);
  const part =
    listing.purpose === 'rent' && listing.occupancy ? PART_OF_HOME[listing.occupancy] : undefined;
  const size = listing.bedrooms != null && listing.bedrooms > 0 ? `${listing.bedrooms} BHK` : null;
  const name = [part, size, shortType(listing.propertyType)].filter(Boolean).join(' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "2,850 sq ft · Owner, today" or "1,640 sq ft · Ready to move". Only what was filled in. */
export function cardDetail(listing: PublicListing, detail: CardDetail, now: Date): string {
  const area = listedAreaSqft(listing);
  const poster = listing.listedBy ? POSTER[listing.listedBy] : null;
  const last =
    detail === 'possession'
      ? listing.possessionStatus && POSSESSION[listing.possessionStatus]
      : [poster, postedAgo(listing.publishedAt, now)].filter(Boolean).join(', ');
  return [area ? formatArea(area) : null, last].filter(Boolean).join(' · ');
}
