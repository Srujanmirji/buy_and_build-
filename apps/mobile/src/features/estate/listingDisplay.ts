import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';

type PropertyType = PublicListing['propertyType'];

/**
 * What each property type is called, here and on the form that posts one.
 *
 * Moved out of `sell/property.tsx` when the browse screens needed the same
 * words. Two copies is how a listing posted as "Shop or showroom" comes back
 * labelled "commercial_shop".
 */
export const PROPERTY_TYPES: readonly { id: PropertyType; label: string }[] = [
  { id: 'apartment', label: 'Apartment' },
  { id: 'villa', label: 'Villa or independent house' },
  { id: 'plot', label: 'Plot or land' },
  { id: 'commercial_office', label: 'Commercial office' },
  { id: 'commercial_shop', label: 'Shop or showroom' },
  { id: 'warehouse', label: 'Warehouse' },
  { id: 'industrial', label: 'Industrial' },
  { id: 'agricultural', label: 'Agricultural land' },
  { id: 'builder_floor', label: 'Builder floor' },
  { id: 'serviced_apartment', label: 'Serviced apartment' },
  { id: 'farmhouse', label: 'Farmhouse' },
  { id: 'hospitality', label: 'Hospitality' },
  { id: 'other_residential', label: 'Other residential' },
  { id: 'other_commercial', label: 'Other commercial' },
];

export function propertyTypeLabel(id: PropertyType): string {
  return PROPERTY_TYPES.find((type) => type.id === id)?.label ?? id;
}

/**
 * The headline number, or an honest absence of one.
 *
 * A listing for rent quotes its monthly rent; one for sale, its price. A
 * posting without either says so rather than showing ₹0 — every one of the
 * listings live today has a price, but nothing in the schema promises it.
 */
export function listingPrice(
  listing: Pick<PublicListing, 'purpose' | 'salePricePaise' | 'monthlyRentPaise'>,
): string {
  if (listing.purpose === 'rent') {
    return listing.monthlyRentPaise == null
      ? 'Rent on request'
      : `${formatPropertyPrice(listing.monthlyRentPaise)}/month`;
  }

  return listing.salePricePaise == null
    ? 'Price on request'
    : formatPropertyPrice(listing.salePricePaise);
}

/**
 * The short facts line under a card: type, bedrooms, area.
 *
 * Only what was filled in. None of the eight listings live today have
 * bedrooms or area, and "0 BHK · 0 sq.ft" would be inventing a property that
 * nobody described.
 */
export function listingFacts(listing: PublicListing): string[] {
  const facts = [propertyTypeLabel(listing.propertyType)];

  if (listing.bedrooms != null && listing.bedrooms > 0) facts.push(`${listing.bedrooms} BHK`);
  if (listing.builtUpAreaSqft != null && listing.builtUpAreaSqft > 0) {
    facts.push(formatArea(listing.builtUpAreaSqft));
  }

  return facts;
}

/** Where it is, at the precision the server allows — never the exact address. */
export function listingPlace(listing: PublicListing): string {
  return [listing.localityPublic, listing.city].filter((part) => part.trim() !== '').join(', ');
}

/**
 * A poster's own listing, in words — the public screens only ever see
 * "published", but the owner sees every state theirs passes through.
 *
 * The contract types status as a plain string, so an unknown one falls back
 * to itself rather than to a confident wrong label.
 */
const LISTING_STATUS: Record<string, string> = {
  draft: 'Draft — not submitted',
  pending_review: 'Waiting for review',
  under_review: 'Being reviewed',
  published: 'Live',
  changes_required: 'Changes needed',
  paused: 'Paused',
  unavailable: 'No longer available',
  rejected: 'Taken down',
};

export function listingStatusLabel(status: string): string {
  return LISTING_STATUS[status] ?? status.replace(/_/g, ' ');
}

/** Only a published listing has a public page; anything else would 404. */
export function isListingPublic(status: string): boolean {
  return status === 'published';
}

/**
 * Who posted it, and only what was actually checked: an owner's DigiLocker
 * pass, our team's agent approval, or the staff-granted designation. The same
 * words as the website, so a listing does not read differently on a phone.
 */
export type SellerBadgeKind = 'owner' | 'owner_verified' | 'bnb_verified_agent' | 'agent_verified' | 'agent' | 'builder';

export function sellerBadge(
  listing: Pick<PublicListing, 'listedBy' | 'postedByApprovedAgent' | 'postedByVerifiedOwner' | 'postedByBnbVerifiedAgent'>,
): { label: string; kind: SellerBadgeKind; isVerified: boolean } | null {
  switch (listing.listedBy) {
    case 'owner':
      return listing.postedByVerifiedOwner === true
        ? { label: 'Verified Owner · ID checked', kind: 'owner_verified', isVerified: true }
        : { label: 'Posted by Owner', kind: 'owner', isVerified: false };
    case 'agent':
    case 'builder': {
      if (listing.postedByBnbVerifiedAgent === true) {
        return { label: 'Buy N Build Verified Agent', kind: 'bnb_verified_agent', isVerified: true };
      }
      const who = listing.listedBy === 'agent' ? 'Agent' : 'Builder';
      return listing.postedByApprovedAgent === true
        ? { label: `Posted by ${who} · Verified`, kind: 'agent_verified', isVerified: true }
        : { label: `Posted by ${who}`, kind: listing.listedBy, isVerified: false };
    }
    default:
      return null;
  }
}

const FURNISHING: Record<NonNullable<PublicListing['furnishing']>, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Fully furnished',
};

export function furnishingLabel(listing: Pick<PublicListing, 'furnishing'>): string | null {
  return listing.furnishing ? FURNISHING[listing.furnishing] : null;
}

type FurnishingItems = NonNullable<PublicListing['furnishingItems']>;

/** The website's list and order (shared/lib/furnishing-items.ts). */
export const FURNISHING_ITEMS: readonly { key: keyof NonNullable<PublicListing['furnishingItems']>; label: string }[] = [
  { key: 'fan', label: 'Fan' },
  { key: 'light', label: 'Light' },
  { key: 'ac', label: 'AC' },
  { key: 'bed', label: 'Bed' },
  { key: 'wardrobe', label: 'Wardrobe' },
  { key: 'tv', label: 'TV' },
  { key: 'fridge', label: 'Fridge' },
  { key: 'washing_machine', label: 'Washing machine' },
  { key: 'geyser', label: 'Geyser' },
  { key: 'sofa', label: 'Sofa' },
  { key: 'dining_table', label: 'Dining table' },
  { key: 'modular_kitchen', label: 'Modular kitchen' },
  { key: 'chimney', label: 'Chimney' },
  { key: 'microwave', label: 'Microwave' },
  { key: 'water_purifier', label: 'Water purifier' },
  { key: 'exhaust_fan', label: 'Exhaust fan' },
  { key: 'curtains', label: 'Curtains' },
  { key: 'gas_stove', label: 'Gas stove' },
];

/** The most of any one item a listing can claim; the API refuses more. */
export const FURNISHING_ITEM_MAX = 20;

/**
 * The items with one count changed, as a new object: capped at the API's
 * limit, and an item at zero left out entirely rather than sent as 0.
 */
export function withItemCount(items: FurnishingItems, key: keyof FurnishingItems, count: number): FurnishingItems {
  const next: FurnishingItems = { ...items, [key]: Math.min(Math.max(count, 0), FURNISHING_ITEM_MAX) };
  return Object.fromEntries(Object.entries(next).filter(([, n]) => (n ?? 0) > 0));
}

/** What comes with it: "3 × Fan", or just "AC" for one. Nothing the poster left at zero. */
export function furnishedItems(listing: Pick<PublicListing, 'furnishingItems'>): string[] {
  return FURNISHING_ITEMS.flatMap(({ key, label }) => {
    const count = listing.furnishingItems?.[key] ?? 0;
    if (count <= 0) return [];
    return [count === 1 ? label : `${count} × ${label}`];
  });
}

/**
 * The poster's pin, opened in Google Maps (the app if installed, else the
 * browser). The pin is public by the owner's decision; the address is not.
 */
export function mapsUrl(listing: Pick<PublicListing, 'latitude' | 'longitude'>): string | null {
  if (listing.latitude == null || listing.longitude == null) return null;
  return `https://www.google.com/maps/search/?api=1&query=${listing.latitude},${listing.longitude}`;
}

/** "north_east" → "North east". */
function humanise(value: string): string {
  const words = value.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

const PARKING: Record<string, string> = {
  none: 'None',
  two_wheeler: 'Two-wheeler',
  four_wheeler: 'Car',
  both: 'Car and two-wheeler',
};

export type SpecIcon = 'bed' | 'area' | 'home' | 'arrow' | 'building' | 'key';

/**
 * The website card's six facts, always in the same places so rows compare
 * down the list. A fact the poster left out is null, drawn as a dash.
 */
export function listingSpecs(listing: PublicListing): { icon: SpecIcon; label: string; value: string | null }[] {
  const bhk = listing.bedrooms != null ? `${listing.bedrooms} BHK` : null;
  const baths = listing.bathrooms ? `${listing.bathrooms} Bath` : null;
  const floor =
    listing.propertyFloor == null
      ? null
      : `${listing.propertyFloor === 0 ? 'Ground' : ordinal(listing.propertyFloor)}${
          listing.totalFloors ? ` of ${listing.totalFloors}` : ''
        }`;

  return [
    { icon: 'bed', label: 'Config', value: [bhk, baths].filter(Boolean).join(' + ') || null },
    { icon: 'area', label: 'Area', value: listing.builtUpAreaSqft ? formatArea(listing.builtUpAreaSqft) : null },
    { icon: 'home', label: 'Furnishing', value: furnishingLabel(listing) },
    { icon: 'arrow', label: 'Facing', value: listing.facing ? `${humanise(listing.facing)} facing` : null },
    { icon: 'building', label: 'Floor', value: floor },
    { icon: 'key', label: 'Parking', value: listing.parking ? (PARKING[listing.parking] ?? humanise(listing.parking)) : null },
  ];
}

/** The price as the website sets it: the amount large, "/ month" small beside it. */
export function priceParts(
  listing: Pick<PublicListing, 'purpose' | 'salePricePaise' | 'monthlyRentPaise'>,
): { amount: string; per: string | null } {
  const paise = listing.purpose === 'rent' ? listing.monthlyRentPaise : listing.salePricePaise;
  if (paise == null) return { amount: 'Price on request', per: null };
  return { amount: formatPropertyPrice(paise), per: listing.purpose === 'rent' ? '/ month' : null };
}
