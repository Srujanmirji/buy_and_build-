import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '../../lib/area.ts';
import { formatShortDate } from '../../lib/dates.ts';
import { cardPrice, homeName } from '../estate/listingCard.ts';
import { COMMERCIAL_TYPES, PLOT_TYPES } from '../estate/searchFilters.ts';

/** Page 2 draws three homes in "New near you"; the rest are behind See all. */
const NEW_HOMES = 3;

const publishedTime = (listing: PublicListing): number =>
  listing.publishedAt ? Date.parse(listing.publishedAt) || 0 : 0;

const isHome = ({ propertyType }: PublicListing): boolean =>
  !COMMERCIAL_TYPES.includes(propertyType) && !PLOT_TYPES.includes(propertyType);

/**
 * What Home shows, from the newest listings for sale and for rent. "See this
 * home" opens the page on a home: the newest for sale with a photo, because "Buy"
 * is what is chosen above it, else the newest to rent. A shop or a plot opens it
 * only when there is no home. The next newest follow.
 */
export function newestHomes(listings: readonly PublicListing[]): {
  featured: PublicListing | null;
  others: PublicListing[];
} {
  const newest = [...listings].sort((a, b) => publishedTime(b) - publishedTime(a));
  const homes = newest.filter(isHome);
  const forSale = homes.filter((listing) => listing.purpose === 'sale');
  const withPhoto = ({ coverImageUrl }: PublicListing) => Boolean(coverImageUrl);
  const featured =
    forSale.find(withPhoto) ?? homes.find(withPhoto) ?? homes[0] ?? newest[0] ?? null;
  return { featured, others: newest.filter((listing) => listing !== featured).slice(0, NEW_HOMES) };
}

/** "Available now", or the day a rental frees up; null when the poster gave no date. */
function availability(listing: PublicListing, now: Date): string | null {
  const from = formatShortDate(listing.availableFrom);
  if (listing.purpose !== 'rent' || !listing.availableFrom || from === null) return null;
  return Date.parse(listing.availableFrom) <= now.getTime()
    ? 'Available now'
    : `Available from ${from}`;
}

const POSSESSION = { ready: 'Ready to move', under_construction: 'Under construction' } as const;

export interface HomeWords {
  /** "₹96 L", "₹62,000 a month". */
  price: string;
  /** "4 BHK villa, 2,850 sq ft", on a card under "New near you". */
  home: string;
  /** "Keshwapur", then whether it is ready or free, only when the poster said. */
  place: string;
  /** "3 BHK house, Navanagar", beside the large price; ready or free follows here too. */
  featured: string;
}

const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(', ');

/** A home in short words, for the price card and the cards under it. */
export function homeWords(listing: PublicListing, now: Date): HomeWords {
  const { amount, unit } = cardPrice(listing);
  const name = homeName(listing);
  const area = listedAreaSqft(listing) ?? listing.plotAreaSqft;
  const status =
    availability(listing, now) ??
    (listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null);
  const state = status && status.charAt(0).toLowerCase() + status.slice(1);
  const locality = listing.localityPublic.trim() || listing.city.trim();
  return {
    price: joined(unit ? `${amount} ${unit}` : amount),
    home: joined(name, area ? formatArea(area) : null),
    place: joined(locality, state),
    featured: joined(name, locality, state),
  };
}
