import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import { formatShortDate, postedAgo } from '../../lib/dates.ts';
import { imageUri } from '../../lib/images.ts';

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
  { id: 'independent_house', label: 'Independent house' },
  { id: 'duplex', label: 'Duplex' },
  { id: 'penthouse', label: 'Penthouse' },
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

const PAISE_PER_RUPEE = 100;

/** "₹4,026 / sq.ft" for a sale with an area, in whole rupees; null when either is missing. */
export function pricePerSqft(listing: Pick<PublicListing, 'purpose' | 'salePricePaise' | 'builtUpAreaSqft'>): string | null {
  const { salePricePaise: paise, builtUpAreaSqft: area } = listing;
  if (listing.purpose !== 'sale' || paise == null || area == null || area <= 0) return null;
  const rupees = Math.round(paise / area / PAISE_PER_RUPEE);
  return `${formatINR(rupees * PAISE_PER_RUPEE)} / sq.ft`;
}

const PG_FOR: Record<NonNullable<PublicListing['pgFor']>, string> = {
  men: 'PG for men',
  women: 'PG for women',
  anyone: 'PG for anyone',
};

/** A card's main line: "3 BHK apartment · 1,540 sq ft", or "PG for women". Only what was filled in. */
export function cardHeadline(listing: PublicListing): string {
  if (listing.propertyType === 'pg') return listing.pgFor ? PG_FOR[listing.pgFor] : 'PG';
  const type = propertyTypeLabel(listing.propertyType).toLowerCase();
  const what = listing.bedrooms != null && listing.bedrooms > 0 ? `${listing.bedrooms} BHK ${type}` : propertyTypeLabel(listing.propertyType);
  const area = listing.builtUpAreaSqft != null && listing.builtUpAreaSqft > 0 ? formatArea(listing.builtUpAreaSqft) : null;
  return [what, area].filter(Boolean).join(' · ');
}

const POSTER: Record<NonNullable<PublicListing['listedBy']>, string> = { owner: 'Owner', agent: 'Agent', builder: 'Builder' };
const POSSESSION: Record<NonNullable<PublicListing['possessionStatus']>, string> = {
  ready: 'Ready to move',
  under_construction: 'Under construction',
};

/** A card's quiet line: "Saptapur, Dharwad · Ready to move · Owner, 2 days ago". */
export function cardMeta(listing: PublicListing, now: Date): string {
  const posted = postedAgo(listing.publishedAt, now);
  const poster = listing.listedBy ? POSTER[listing.listedBy] : null;
  return [
    listingPlace(listing),
    listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null,
    listing.propertyType === 'pg' && (listing.meals?.length ?? 0) > 0 ? 'Meals included' : null,
    [poster, posted].filter(Boolean).join(', ') || null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The short badge words over a photo (screen 4): only what the product verifies; null otherwise. */
export function photoBadge(listing: Parameters<typeof sellerBadge>[0]): string | null {
  const badge = sellerBadge(listing);
  if (!badge?.isVerified) return null;
  return badge.kind === 'owner_verified' ? 'Verified owner' : 'Verified agent';
}

/** What a home that left the market says on a saved card: never colour alone. */
export function unavailableLabel(listing: Pick<PublicListing, 'purpose'>): string {
  return listing.purpose === 'rent' ? 'Rented out' : 'Sold';
}

/** The fact tiles on the details screen (screen 5): only what the poster filled in. */
export function detailFacts(listing: PublicListing): { label: string; value: string }[] {
  const facts: [string, string | null][] = [
    ['Bedrooms', listing.bedrooms != null && listing.bedrooms > 0 ? String(listing.bedrooms) : null],
    ['Bathrooms', listing.bathrooms != null && listing.bathrooms > 0 ? String(listing.bathrooms) : null],
    ['Area', listing.builtUpAreaSqft != null && listing.builtUpAreaSqft > 0 ? formatArea(listing.builtUpAreaSqft) : null],
    ['Furnishing', furnishingLabel(listing)],
    [
      'Floor',
      listing.propertyFloor != null
        ? listing.totalFloors != null
          ? `${listing.propertyFloor} of ${listing.totalFloors}`
          : String(listing.propertyFloor)
        : null,
    ],
    ['Available', listing.purpose === 'rent' ? formatShortDate(listing.availableFrom) : null],
    // Buyers check it on the state RERA site; the detail screen only, not the card's one line.
    ['RERA', listing.reraNumber || null],
  ];
  return facts.filter((fact): fact is [string, string] => fact[1] !== null).map(([label, value]) => ({ label, value }));
}

/** "Deposit ₹56,000 · Maintenance ₹2,000/month": a rental's other money, when given. */
export function rentTerms(listing: Pick<PublicListing, 'purpose' | 'securityDepositPaise' | 'maintenancePaise'>): string | null {
  if (listing.purpose !== 'rent') return null;
  const parts = [
    listing.securityDepositPaise != null && listing.securityDepositPaise > 0
      ? `Deposit ${formatINR(listing.securityDepositPaise)}`
      : null,
    listing.maintenancePaise != null && listing.maintenancePaise > 0
      ? `Maintenance ${formatINR(listing.maintenancePaise)}/month`
      : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

const TENANTS: Record<NonNullable<PublicListing['preferredTenants']>[number], string> = {
  family: 'Families',
  bachelor_men: 'Single men',
  bachelor_women: 'Single women',
  company: 'Company lease',
};

/** "Families · Pets allowed · Non-veg allowed": house rules, only what the owner said. */
export function houseRules(listing: Pick<PublicListing, 'preferredTenants' | 'petsAllowed' | 'nonVegAllowed'>): string | null {
  const rules = [
    ...(listing.preferredTenants ?? []).map((tenant) => TENANTS[tenant]),
    listing.petsAllowed === true ? 'Pets allowed' : listing.petsAllowed === false ? 'No pets' : null,
    listing.nonVegAllowed === true ? 'Non-veg allowed' : listing.nonVegAllowed === false ? 'Vegetarian only' : null,
  ].filter(Boolean);
  return rules.length > 0 ? rules.join(' · ') : null;
}

/** "For rent", "For sale" or "PG": the deal badge beside the verified one. */
export function dealLabel(listing: Pick<PublicListing, 'purpose' | 'propertyType'>): string {
  if (listing.propertyType === 'pg') return 'PG';
  return listing.purpose === 'rent' ? 'For rent' : 'For sale';
}

/** Every photo a phone can load, cover first; the cover alone when the full list didn't come back. */
export function photoUrls(listing: Pick<PublicListing, 'photos' | 'coverImageUrl'>, baseUrl: string): string[] {
  const photos = listing.photos ?? [];
  const ordered = [...photos.filter((photo) => photo.isCover), ...photos.filter((photo) => !photo.isCover)];
  const paths = ordered.length > 0 ? ordered.map((photo) => photo.url) : [listing.coverImageUrl];
  return paths.map((path) => imageUri(path, baseUrl)).filter((uri): uri is string => uri !== null);
}

const POSTED_BY: Record<NonNullable<PublicListing['listedBy']>, string> = {
  owner: 'Posted by the owner',
  agent: 'Posted by an agent',
  builder: 'Posted by the builder',
};

/** "Posted by the owner · 6 days ago" under the details title. */
export function postedLine(listing: Pick<PublicListing, 'listedBy' | 'publishedAt'>, now: Date): string {
  return [listing.listedBy ? POSTED_BY[listing.listedBy] : null, postedAgo(listing.publishedAt, now)]
    .filter(Boolean)
    .join(' · ');
}
