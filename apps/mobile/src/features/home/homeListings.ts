import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, listedAreaSqft } from '@buybuild/utils/formatters';
import { formatShortDate } from '../../lib/dates.ts';
import { priceParts, propertyTypeLabel } from '../estate/listingDisplay.ts';

/** The design draws two homes under "New near you"; the rest are behind See all. */
const NEW_HOMES = 2;

const publishedTime = (listing: PublicListing): number => (listing.publishedAt ? Date.parse(listing.publishedAt) || 0 : 0);

/**
 * What Home shows, from the newest homes for sale and for rent: the newest one
 * with a photo opens the page (the newest of all when none has one), and the
 * next newest follow it.
 */
export function newestHomes(listings: readonly PublicListing[]): { featured: PublicListing | null; others: PublicListing[] } {
  const newest = [...listings].sort((a, b) => publishedTime(b) - publishedTime(a));
  const featured = newest.find((listing) => listing.coverImageUrl) ?? newest[0] ?? null;
  return { featured, others: newest.filter((listing) => listing !== featured).slice(0, NEW_HOMES) };
}

/** Shorter than the posting form's names, as the design words them. */
const SHORT_TYPE: Partial<Record<PublicListing['propertyType'], string>> = { apartment: 'Flat', villa: 'Villa' };
const PG_FOR: Record<NonNullable<PublicListing['pgFor']>, string> = {
  men: 'PG for men',
  women: 'PG for women',
  anyone: 'PG for anyone',
};

function kindOf(listing: PublicListing): string {
  if (listing.propertyType === 'pg') return listing.pgFor ? PG_FOR[listing.pgFor] : 'PG';
  const type = SHORT_TYPE[listing.propertyType] ?? propertyTypeLabel(listing.propertyType);
  return listing.bedrooms ? `${listing.bedrooms} BHK ${type.toLowerCase()}` : type;
}

/** "Available now", or the day a rental frees up; null when the poster gave no date. */
function availability(listing: PublicListing, now: Date): string | null {
  const from = formatShortDate(listing.availableFrom);
  if (listing.purpose !== 'rent' || !listing.availableFrom || from === null) return null;
  return Date.parse(listing.availableFrom) <= now.getTime() ? 'Available now' : `Available from ${from}`;
}

const POSSESSION = { ready: 'Ready to move', under_construction: 'Under construction' } as const;

export interface HomeWords {
  price: string;
  /** "a month", after a rent. */
  unit?: string;
  /** "3 BHK flat, Gokul Road" */
  line: string;
  /** "1,640 sq ft · Ready to move". Only what the poster filled in, so it can be ''. */
  detail: string;
}

/** A home in the design's words, for the hero and the cards under it. */
export function homeWords(listing: PublicListing, now: Date): HomeWords {
  const { amount, per } = priceParts(listing);
  const area = listedAreaSqft(listing) ?? listing.plotAreaSqft;
  const status = availability(listing, now) ?? (listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null);
  return {
    price: amount,
    unit: per ? 'a month' : undefined,
    line: [kindOf(listing), listing.localityPublic.trim() || listing.city.trim()].filter(Boolean).join(', '),
    detail: [area ? formatArea(area).replace('sq.ft', 'sq ft') : null, status].filter(Boolean).join(' · '),
  };
}
