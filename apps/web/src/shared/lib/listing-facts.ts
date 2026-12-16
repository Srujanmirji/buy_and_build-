import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, listedAreaSqft } from '@buybuild/utils/formatters';
import { LOCATED_IN_OPTIONS, SUBTYPE_OPTIONS, TRANSACTION_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { CONDITION_OPTIONS, FLOORING_OPTIONS, KITCHEN_OPTIONS, RENT_MODE_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { areaText } from './listing-area';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';
import { OTHER_ROOM_OPTIONS, OVERLOOKING_OPTIONS, amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { HELD_DOC_OPTIONS, KHATA_OPTIONS, visitLabel } from '@buybuild/utils/listing-form/post-review';
import { OWNERSHIP_LABELS } from '@buybuild/utils/listing-form/post-inputs';

export interface ListingFact {
  label: string;
  value: string;
}

const FURNISHING: Record<NonNullable<PublicListing['furnishing']>, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Fully furnished',
};

const PARKING: Record<string, string> = {
  none: 'None',
  two_wheeler: 'Two-wheeler',
  four_wheeler: 'Car',
  both: 'Car and two-wheeler',
};

export const POSSESSION: Record<NonNullable<PublicListing['possessionStatus']>, string> = {
  ready: 'Ready to move',
  under_construction: 'Under construction',
};

/** How the title is held; exported so the post form offers the same words. */
export const OWNERSHIP: Readonly<Record<NonNullable<PublicListing['ownershipType']>, string>> = OWNERSHIP_LABELS;

const WATER: Record<NonNullable<PublicListing['waterSupply']>, string> = {
  corporation: 'Corporation',
  borewell: 'Borewell',
  both: 'Corporation and borewell',
  none: 'No water connection',
};

const TENANTS: Record<string, string> = {
  family: 'Family',
  bachelor_men: 'Bachelors (men)',
  bachelor_women: 'Bachelors (women)',
  company: 'Company lease',
};

/** Land is measured by its plot; anything built on it, by the building. */

/** A stored value in words: "north_east" → "North east". */
export function humanise(value: string): string {
  const words = value.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  const suffix = ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/** "2nd of 4", "Ground of 4", or null when the poster did not say. */
export function floorLabel(floor: number | null | undefined, total: number | null | undefined): string | null {
  if (floor == null) return null;
  const at = floor === 0 ? 'Ground' : ordinal(floor);
  return total ? `${at} of ${total}` : at;
}

export function ageLabel(years: number | null | undefined): string | null {
  if (years == null) return null;
  if (years === 0) return 'Under a year';
  return years === 1 ? '1 year' : `${years} years`;
}

/** The label the post form gives one stored choice, or null when there is none. */
export function optionLabel(options: ReadonlyArray<{ value: string; label: string }>, value: string | null | undefined): string | null {
  return value ? (options.find((option) => option.value === value)?.label ?? humanise(value)) : null;
}

/** "12 × 10 ft, 11 × 10 ft": each bedroom's size, in the order entered. */
function bedroomSizesLabel(sizes: PublicListing['bedroomSizes']): string | null {
  return sizes?.length ? sizes.map((size) => `${size.lengthFt} × ${size.breadthFt} ft`).join(', ') : null;
}

/** "2 covered, 1 open": the parking spaces counted, zero left out. */
function parkingCount(listing: PublicListing): string | null {
  const parts = [
    listing.coveredParking ? `${listing.coveredParking} covered` : null,
    listing.openParking ? `${listing.openParking} open` : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(', ') : null;
}

/** "Pooja room, Study room" in the form's order, or null when none are known. */
export function labelsOf(options: ReadonlyArray<{ value: string; label: string }>, values: readonly string[] | null | undefined): string | null {
  const labels = options.filter((option) => values?.includes(option.value)).map((option) => option.label);
  return labels.length ? labels.join(', ') : null;
}

/**
 * The details a buyer checks after price and size, in the order they check
 * them. Only what the poster gave: a fact we were not told is left out
 * rather than shown as a dash.
 */
export function listingFacts(listing: PublicListing): ListingFact[] {
  const isLand = LAND_TYPES.has(listing.propertyType);
  // A home changed to an office may still hold its old rooms and views: shown only where they are asked.
  const ask = amenityQuestions(listing.propertyType, listing.purpose);
  // Papers and RERA are asked of agents and builders too: credit each statement to whoever made it.
  const poster = listing.listedBy ?? 'poster';
  const stated = `(as stated by the ${poster})`;
  const candidates: Array<[string, string | null]> = [
    ['Kind', subtypeLabel(listing.propertyType, listing.propertySubtype)],
    ['New or resale', optionLabel(TRANSACTION_OPTIONS, listing.transactionType)],
    ['Rent type', listing.purpose === 'rent' ? optionLabel(RENT_MODE_OPTIONS, listing.rentMode) : null],
    ['Current condition', optionLabel(CONDITION_OPTIONS, listing.currentCondition)],
    ['PG name', listing.pgName ?? null],
    ['PG for', listing.pgFor ? PG_FOR[listing.pgFor] : null],
    ['Suitable for', listing.pgSuitableFor?.length ? listing.pgSuitableFor.map((kind) => SUITABLE[kind]).join(', ') : null],
    ['Meals', listing.propertyType === 'pg' ? mealsLabel(listing.meals ?? []) : null],
    ['Gate closes', listing.gateClosesAt ? clockLabel(listing.gateClosesAt) : null],
    ['Overnight guests', listing.guestsAllowed == null ? null : listing.guestsAllowed ? 'Allowed' : 'Not allowed'],
    ['Located in', LOCATED_IN_OPTIONS.find((option) => option.value === listing.locatedIn)?.label ?? null],
    ['Built-up area', !isLand && listing.builtUpAreaSqft ? areaText(listing.builtUpAreaSqft, listing) : null],
    ['Carpet area', listing.carpetAreaSqft ? areaText(listing.carpetAreaSqft, listing) : null],
    ['Super built-up area', listing.superBuiltUpAreaSqft ? areaText(listing.superBuiltUpAreaSqft, listing) : null],
    ['Booking amount', listing.bookingAmountPaise ? formatINR(listing.bookingAmountPaise) : null],
    ['Annual dues', listing.annualDuesPaise ? formatINR(listing.annualDuesPaise) : null],
    // A plot's area is already the headline figure.
    ['Plot area', !isLand && listing.plotAreaSqft ? areaText(listing.plotAreaSqft, listing) : null],
    ['Floor', floorLabel(listing.propertyFloor, listing.totalFloors)],
    ['Facing', listing.facing ? humanise(listing.facing) : null],
    ['Age', ageLabel(listing.propertyAgeYears)],
    ['Balconies', listing.balconies == null ? null : `${listing.balconies}`],
    ['Bedroom sizes', bedroomSizesLabel(listing.bedroomSizes)],
    ['Kitchen', optionLabel(KITCHEN_OPTIONS, listing.kitchenType)],
    ['Flooring', labelsOf(FLOORING_OPTIONS, listing.flooring)],
    ['Other rooms', ask.otherRooms ? labelsOf(OTHER_ROOM_OPTIONS, listing.otherRooms) : null],
    ['Overlooks', ask.overlooking ? labelsOf(OVERLOOKING_OPTIONS, listing.overlooking) : null],
    ['Furnishing', listing.furnishing ? FURNISHING[listing.furnishing] : null],
    ['Parking', listing.parking ? (PARKING[listing.parking] ?? humanise(listing.parking)) : null],
    ['Parking spaces', parkingCount(listing)],
    ['Possession', listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null],
    ['RERA', listing.reraNumber ?? null],
    ['Ownership', listing.ownershipType ? OWNERSHIP[listing.ownershipType] : null],
    ['Water supply', listing.waterSupply ? WATER[listing.waterSupply] : null],
    ['Gated security', listing.hasGatedSecurity == null ? null : listing.hasGatedSecurity ? 'Yes' : 'No'],
    // The review step (PR 6b): when to visit, and papers in the poster's own words. Nothing private.
    ['Visits', listing.visitAvailability ? visitLabel(listing.visitAvailability) : null],
    [`${poster[0].toUpperCase()}${poster.slice(1)} says they have`, heldDocsLabel(listing)],
    ['Khata', khataLabel(listing, stated)],
    [
      'RERA approved layout',
      listing.reraApproved == null ? null : `${listing.reraApproved ? 'Yes' : 'No'} ${stated}`,
    ],
  ];

  return candidates
    .filter((candidate): candidate is [string, string] => candidate[1] !== null)
    .map(([label, value]) => ({ label, value }));
}


/** "Sale deed, Occupancy certificate": the documents the poster says they hold. */
function heldDocsLabel(listing: PublicListing): string | null {
  const held = HELD_DOC_OPTIONS.filter((option) => listing.legalDocs?.[option.value] === true).map((option) => option.label);
  return held.length > 0 ? held.join(', ') : null;
}

/** A khata the poster names; "Not applicable" says nothing a buyer can use. */
function khataLabel(listing: PublicListing, stated: string): string | null {
  const khata = listing.legalDocs?.khata;
  if (!khata || khata === 'none') return null;
  return `${KHATA_OPTIONS.find((option) => option.value === khata)?.label ?? khata} ${stated}`;
}

/** Sale price per square foot, in rupees: plots by plot area, buildings by built-up. */
export function ratePerSqft(listing: PublicListing): number | null {
  if (listing.purpose !== 'sale' || !listing.salePricePaise) return null;
  const area = LAND_TYPES.has(listing.propertyType) ? listing.plotAreaSqft : listedAreaSqft(listing);
  return area ? Math.round(listing.salePricePaise / 100 / area) : null;
}

/** What the post form calls each type, so a listing reads the way it was posted. */
const PROPERTY_TYPE: Partial<Record<PublicListing['propertyType'], string>> = {
  villa: 'Independent house / Villa',
  independent_house: 'Independent house',
  commercial_office: 'Office space',
  commercial_shop: 'Shop / Showroom',
  agricultural: 'Agricultural land',
  builder_floor: 'Builder floor',
  serviced_apartment: 'Serviced apartment',
  other_residential: 'Residential property',
  other_commercial: 'Commercial property',
  pg: 'PG / Co-living',
};

export function propertyTypeLabel(type: PublicListing['propertyType']): string {
  return PROPERTY_TYPE[type] ?? humanise(type);
}

export function furnishingLabel(furnishing: PublicListing['furnishing']): string | null {
  return furnishing ? FURNISHING[furnishing] : null;
}

export function parkingLabel(parking: string | null | undefined): string | null {
  return parking ? (PARKING[parking] ?? humanise(parking)) : null;
}

export interface RuleBadge {
  label: string;
  /** True for something the owner allows, false for something they do not. */
  isAllowed: boolean;
}

/** The yes-or-no rules of a rental, worded as badges. Unanswered ones are left out. */
export function houseRuleBadges(listing: PublicListing): RuleBadge[] {
  if (listing.purpose !== 'rent') return [];
  const answer = (value: boolean | null | undefined, yes: string, no: string): RuleBadge[] =>
    value == null ? [] : [{ label: value ? yes : no, isAllowed: value }];
  return [
    ...(listing.preferredTenants ?? []).map((kind) => ({
      label: `${TENANTS[kind] ?? humanise(kind)} welcome`,
      isAllowed: true,
    })),
    ...answer(listing.nonVegAllowed, 'Non-veg allowed', 'No non-veg cooking'),
    ...answer(listing.petsAllowed, 'Pets allowed', 'No pets'),
  ];
}

const months = (n: number) => (n === 1 ? '1 month' : `${n} months`);
const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
/** A PG's lock-in is in days; older listings and other rentals use months. */
function lockIn(listing: PublicListing): string | null {
  if (listing.pgLockInDays != null) return listing.pgLockInDays === 0 ? 'None' : days(listing.pgLockInDays);
  if (listing.lockInMonths == null) return null;
  return listing.lockInMonths === 0 ? 'None' : months(listing.lockInMonths);
}
const allowed = (answer: boolean | null | undefined) => (answer == null ? null : answer ? 'Allowed' : 'Not allowed');

/**
 * A rental's house rules, as the owner set them: rules for the home, not
 * labels on tenants. Only answered questions are shown; a sale has none.
 */
export function houseRules(listing: PublicListing): ListingFact[] {
  if (listing.purpose !== 'rent') return [];
  const tenants = listing.preferredTenants ?? [];
  const candidates: Array<[string, string | null]> = [
    ['Who can rent', tenants.length ? tenants.map((kind) => TENANTS[kind] ?? humanise(kind)).join(', ') : null],
    ['Non-veg cooking', allowed(listing.nonVegAllowed)],
    ['Pets', allowed(listing.petsAllowed)],
    [
      'Maintenance',
      listing.isMaintenanceIncluded == null
        ? listing.maintenancePaise === 0
          ? 'None'
          : null
        : listing.isMaintenanceIncluded
          ? 'Included in rent'
          : 'Extra',
    ],
    ['Lock-in', lockIn(listing)],
    ['Notice period', listing.pgNoticeDays != null ? days(listing.pgNoticeDays) : listing.noticeMonths == null ? null : months(listing.noticeMonths)],
  ];
  return candidates
    .filter((candidate): candidate is [string, string] => candidate[1] !== null)
    .map(([label, value]) => ({ label, value }));
}

/** Within this many percent either way, a price reads as "about the median". */
const ABOUT_MEDIAN_PERCENT = 5;

/** "12% below the median", "about the median", or null when there is nothing to compare. */
export function versusMedian(value: number | null | undefined, median: number | null | undefined): string | null {
  if (!value || !median) return null;
  const percent = Math.round(((value - median) / median) * 100);
  if (Math.abs(percent) < ABOUT_MEDIAN_PERCENT) return 'about the median';
  return `${Math.abs(percent)}% ${percent > 0 ? 'above' : 'below'} the median`;
}

/**
 * The one seller-status badge a listing carries.
 *
 * - `owner`: posted by its owner who has not verified their ID. No checkmark.
 * - `owner_verified`: the owner verified their ID with DigiLocker. Proves who
 *   they are, not that they own the property.
 * - `bnb_verified_agent`: an approved agent whom staff also designated a Buy N
 *   Build Verified Agent, with a written reason. The highest-trust badge.
 * - `agent_verified`: an agent or builder whose agent application our team
 *   approved after review. Only that review counts, never the poster's say-so.
 * - `agent` / `builder`: posted by one, not (or not yet) approved. No checkmark.
 */
export type SellerBadgeKind =
  | 'owner'
  | 'owner_verified'
  | 'bnb_verified_agent'
  | 'agent_verified'
  | 'agent'
  | 'builder';

export function sellerBadgeKind(
  listing: Pick<PublicListing, 'listedBy' | 'postedByApprovedAgent' | 'postedByVerifiedOwner' | 'postedByBnbVerifiedAgent'>,
): SellerBadgeKind | null {
  switch (listing.listedBy) {
    case 'owner':
      // Strictly true: only a passed DigiLocker check earns the checkmark.
      return listing.postedByVerifiedOwner === true ? 'owner_verified' : 'owner';
    case 'agent':
    case 'builder':
      // Strictly true: missing, pending, rejected or unknown all read as not approved.
      if (listing.postedByBnbVerifiedAgent === true) return 'bnb_verified_agent';
      return listing.postedByApprovedAgent === true ? 'agent_verified' : listing.listedBy;
    default:
      return null;
  }
}

/** "Bare shell office space" for an office posted as bare shell; null when not given. */
export function subtypeLabel(type: PublicListing['propertyType'], subtype: string | null | undefined): string | null {
  if (!subtype) return null;
  return SUBTYPE_OPTIONS[type]?.options.find((option) => option.value === subtype)?.label ?? null;
}

const PG_FOR: Record<NonNullable<PublicListing['pgFor']>, string> = { men: 'Men', women: 'Women', anyone: 'Anyone' };
const SUITABLE: Record<string, string> = { students: 'Students', working: 'Working people' };
const SHARING: Record<number, string> = { 1: 'Single room', 2: 'Twin sharing', 3: 'Triple sharing', 4: '4+ sharing' };

/** "Women", "Men" or "Anyone". */
export const pgForLabel = (pgFor: PublicListing['pgFor']): string | null => (pgFor ? PG_FOR[pgFor] : null);

export const sharingLabel = (sharing: number): string => SHARING[sharing] ?? `${sharing} sharing`;

/** "Breakfast and dinner", or "No food" for a PG that serves none. */
export function mealsLabel(meals: readonly string[]): string {
  if (meals.length === 0) return 'No food';
  if (meals.length === 3) return 'All meals';
  const words = meals.map((meal) => meal.charAt(0).toUpperCase() + meal.slice(1));
  return words.length === 2 ? `${words[0]} and ${words[1]!.toLowerCase()}` : words[0]!;
}

/** "22:30" → "10:30 pm". */
export function clockLabel(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const half = hours >= 12 ? 'pm' : 'am';
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return `${twelve}:${String(minutes).padStart(2, '0')} ${half}`;
}

/** The line a PG card shows under its price: "Twin sharing · Women · Food included". */
export function pgSummary(listing: PublicListing): string | null {
  if (listing.propertyType !== 'pg') return null;
  const rooms = listing.pgRoomOptions ?? [];
  const cheapest = [...rooms].sort((a, b) => a.rentPaise - b.rentPaise)[0];
  return [
    cheapest ? sharingLabel(cheapest.sharing) : null,
    listing.pgFor && listing.pgFor !== 'anyone' ? PG_FOR[listing.pgFor] : 'Men and women',
    (listing.meals ?? []).length ? 'Food included' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What a rent is for: a PG prices one bed, everything else the whole place. */
export const rentUnit = (listing: Pick<PublicListing, 'propertyType'>): string =>
  listing.propertyType === 'pg' ? ' / bed a month' : ' / month';
