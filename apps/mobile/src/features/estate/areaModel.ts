import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import { formatINR, listedAreaSqft } from '@buybuild/utils/formatters';
import { versusMedian } from '@buybuild/utils/listing-facts';
import { pageKind } from './detail/detailModel.ts';

/**
 * What the property page says about prices around it. Every figure is the
 * server's, worked out from its live listings, and it sends a middle one only
 * once enough homes give it one.
 */

/** The slug the API gives a place; mirrors places.repository on the server. */
export const placeSlug = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** The place to ask about, for a home for sale or rent only: a plot, shop or bed is not set against homes. */
export function areaAsk(listing: PublicListing): { citySlug: string; localitySlug: string } | null {
  const kind = pageKind(listing);
  const citySlug = placeSlug(listing.city);
  const localitySlug = placeSlug(listing.localityPublic);
  return (kind === 'sale' || kind === 'rent') && citySlug && localitySlug
    ? { citySlug, localitySlug }
    : null;
}

interface Figure {
  amount: string;
  paise: number;
}

const figure = (paise: number): Figure => ({
  amount: formatINR(Math.round(paise / 100) * 100),
  paise,
});

/**
 * This home's figure, only where it is the same kind as the middle one: the
 * sale figure is per square foot of the area the server divides by (built-up,
 * else super built-up, else carpet), and a room's rent is not a home's.
 */
function ownPaise(listing: PublicListing): number | null {
  if (!listing.isAvailable) return null;
  if (listing.purpose === 'rent') {
    const isPart = listing.occupancy === 'flatmates' || listing.occupancy === 'sharing';
    return isPart ? null : (listing.monthlyRentPaise ?? null);
  }
  const { salePricePaise } = listing;
  const area = listedAreaSqft(listing);
  return salePricePaise && area ? Math.round(salePricePaise / area) : null;
}

export function areaModel(listing: PublicListing, place: PlaceSummary) {
  const isSale = listing.purpose === 'sale';
  const middle = isSale ? place.medianPricePerSqftPaise : place.medianMonthlyRentPaise;
  if (middle === null) return null;
  const locality = place.locality ?? listing.localityPublic.trim();
  const word = isSale ? 'price' : 'rent';
  const own = ownPaise(listing);
  const versus = versusMedian(own, middle)
    ?.replace('the median', `the middle ${word} here`)
    // As a heading, "About the middle price" reads as a topic.
    .replace(/^about /, 'close to ');
  return {
    locality,
    headline: versus ? versus.charAt(0).toUpperCase() + versus.slice(1) : `The middle ${word} here`,
    about: isSale
      ? `Asking price per sq ft, across the homes and other property for sale in ${locality} now that give an area.`
      : `Asking rent a month, across the ${place.rentCount} rentals listed in ${locality} now.`,
    middleLabel: `Middle ${word}`,
    middle: figure(middle),
    own: own === null ? null : figure(own),
    counts: [
      { value: place.total, label: 'Listed here' },
      { value: place.saleCount, label: 'For sale' },
      { value: place.rentCount, label: 'For rent' },
    ],
    footnote: `Worked out from live listings on Buy N Build, not market data. Every size and type of property is counted together. Half ask more than the middle ${word} and half ask less.`,
  };
}
