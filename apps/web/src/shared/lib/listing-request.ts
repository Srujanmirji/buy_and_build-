import type { SubmitListingRequest } from '@buybuild/contracts/types';

/**
 * A listing as a form holds it, before it becomes a request.
 *
 * Shared by the agent portal's form and the owner's post-property flow, so
 * both send the same rules: rent and sale prices never both, 0 bedrooms is a
 * 1 RK, a question nobody answered is not sent.
 */
export interface ListingFields {
  purpose: SubmitListingRequest['purpose'];
  propertyType: SubmitListingRequest['propertyType'];
  relationship: SubmitListingRequest['relationship'];
  title: string;
  description?: string;
  localityPublic: string;
  city: string;
  state: string;
  pincode?: string;
  /** From the poster's device; sent only as a pair. */
  latitude?: number;
  longitude?: number;
  referralCode?: string;
  transactionType?: SubmitListingRequest['transactionType'];
  occupancy?: SubmitListingRequest['occupancy'];
  subLocality?: string;
  projectName?: string;
  towerName?: string;
  landmark?: string;
  directions?: string;
  /** Never shown to the public. */
  unitNoPrivate?: string;
  exactAddressPrivate?: string;
  salePricePaise?: number;
  monthlyRentPaise?: number;
  maintenancePaise?: number;
  securityDepositPaise?: number;
  availableFrom?: string;
  isPriceNegotiable?: boolean;
  bedrooms?: number;
  bathrooms?: number;
  builtUpAreaSqft?: number;
  plotAreaSqft?: number;
  furnishing?: SubmitListingRequest['furnishing'];
  parking?: string;
  possession?: 'ready' | 'under_construction';
  amenities?: string[];
  furnishingItems?: Record<string, number>;
  carpetAreaSqft?: number;
  superBuiltUpAreaSqft?: number;
  propertySubtype?: string;
  locatedIn?: SubmitListingRequest['locatedIn'];
  isAllInclusivePrice?: boolean;
  isTaxExcluded?: boolean;
  bookingAmountPaise?: number;
  annualDuesPaise?: number;
  propertyFloor?: number;
  totalFloors?: number;
  facing?: SubmitListingRequest['facing'];
  ownershipType?: SubmitListingRequest['ownershipType'];
  propertyAgeYears?: number;
  balconies?: number;
  preferredTenants?: SubmitListingRequest['preferredTenants'];
  nonVegAllowed?: boolean;
  petsAllowed?: boolean;
  isMaintenanceIncluded?: boolean;
  waterSupply?: SubmitListingRequest['waterSupply'];
  hasGatedSecurity?: boolean;
  lockInMonths?: number;
  noticeMonths?: number;
  pgFor?: SubmitListingRequest['pgFor'];
  pgSuitableFor?: SubmitListingRequest['pgSuitableFor'];
  meals?: SubmitListingRequest['meals'];
  gateClosesAt?: string;
  guestsAllowed?: boolean;
  pgName?: string;
  pgRoomOptions?: SubmitListingRequest['pgRoomOptions'];
}

/** Items with a count of at least one, or nothing when none are. */
function furnishingItems(items: Record<string, number> | undefined): Record<string, number> | undefined {
  const kept = Object.entries(items ?? {}).filter(([, n]) => Number.isInteger(n) && n > 0);
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** A positive whole number, or nothing — 0 and blanks mean "not said". */
function count(value: number | undefined): number | undefined {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : undefined;
}

const PARKING = ['none', 'two_wheeler', 'four_wheeler', 'both'] as const;

/**
 * What a form sends when a listing is submitted.
 *
 * Only what the poster actually said. A field a form defaulted and never
 * showed is not sent — that is how every listing came to claim "unfurnished".
 * Undefined keys are dropped by JSON.stringify, so an unanswered question
 * reaches the server as no answer at all.
 */
export function toListingRequest(fields: ListingFields): SubmitListingRequest {
  const isSale = fields.purpose === 'sale';
  const pincode = fields.pincode?.trim();
  const referralCode = fields.referralCode?.trim().toUpperCase();
  const amenities = (fields.amenities ?? []).map((amenity) => amenity.trim()).filter(Boolean);
  // Half a point places the property nowhere, and the server refuses it.
  const hasPoint = Number.isFinite(fields.latitude) && Number.isFinite(fields.longitude);

  return {
    title: fields.title.trim(),
    description: fields.description?.trim() || undefined,
    purpose: fields.purpose,
    propertyType: fields.propertyType,
    localityPublic: fields.localityPublic.trim(),
    city: fields.city.trim(),
    state: fields.state.trim(),
    relationship: fields.relationship,
    pincode: pincode || undefined,
    latitude: hasPoint ? fields.latitude : undefined,
    longitude: hasPoint ? fields.longitude : undefined,
    referralCode: referralCode || undefined,
    // New or resale is a buyer's question; whole, shared or flatmate a tenant's.
    transactionType: isSale ? fields.transactionType : undefined,
    occupancy: isSale ? undefined : fields.occupancy,
    subLocality: fields.subLocality?.trim() || undefined,
    projectName: fields.projectName?.trim() || undefined,
    towerName: fields.towerName?.trim() || undefined,
    landmark: fields.landmark?.trim() || undefined,
    directions: fields.directions?.trim() || undefined,
    unitNoPrivate: fields.unitNoPrivate?.trim() || undefined,
    exactAddressPrivate: fields.exactAddressPrivate?.trim() || undefined,

    salePricePaise: isSale ? count(fields.salePricePaise) : undefined,
    monthlyRentPaise: isSale ? undefined : count(fields.monthlyRentPaise),
    // 0 is a real answer: no maintenance charge at all.
    maintenancePaise: fields.maintenancePaise === 0 ? 0 : count(fields.maintenancePaise),
    securityDepositPaise: isSale ? undefined : count(fields.securityDepositPaise),
    availableFrom: isSale ? undefined : fields.availableFrom || undefined,
    isPriceNegotiable: fields.isPriceNegotiable,

    // 0 is a real answer here: a 1 RK has no separate bedroom.
    bedrooms: fields.bedrooms === 0 ? 0 : count(fields.bedrooms),
    bathrooms: count(fields.bathrooms),
    builtUpAreaSqft: count(fields.builtUpAreaSqft),
    plotAreaSqft: count(fields.plotAreaSqft),
    furnishing: fields.furnishing,
    // Older drafts held 'covered', which the API never accepted; that was a
    // guess, not an answer, so anything outside the list is not sent.
    parking: PARKING.find((value) => value === fields.parking),
    possessionStatus: isSale ? fields.possession : undefined,
    amenities: amenities.length ? amenities : undefined,
    furnishingItems: furnishingItems(fields.furnishingItems),
    carpetAreaSqft: count(fields.carpetAreaSqft),
    superBuiltUpAreaSqft: count(fields.superBuiltUpAreaSqft),
    propertySubtype: fields.propertySubtype || undefined,
    locatedIn: fields.locatedIn,
    isAllInclusivePrice: fields.isAllInclusivePrice,
    isTaxExcluded: fields.isTaxExcluded,
    // Booking amount and yearly dues are part of buying, not renting.
    bookingAmountPaise: isSale ? count(fields.bookingAmountPaise) : undefined,
    annualDuesPaise: isSale ? count(fields.annualDuesPaise) : undefined,
    propertyFloor: fields.propertyFloor,
    totalFloors: count(fields.totalFloors),
    facing: fields.facing,
    // How the title is held is a buyer's question, not a tenant's.
    ownershipType: isSale ? fields.ownershipType : undefined,
    propertyAgeYears: fields.propertyAgeYears,
    balconies: fields.balconies,
    // House rules only mean anything for a rental.
    preferredTenants: isSale ? undefined : fields.preferredTenants,
    nonVegAllowed: isSale ? undefined : fields.nonVegAllowed,
    petsAllowed: isSale ? undefined : fields.petsAllowed,
    isMaintenanceIncluded: isSale ? undefined : fields.isMaintenanceIncluded,
    waterSupply: fields.waterSupply,
    hasGatedSecurity: fields.hasGatedSecurity,
    ...pgRequest(fields),
    lockInMonths: isSale ? undefined : fields.lockInMonths,
    noticeMonths: isSale ? undefined : fields.noticeMonths,
  };
}

/** A PG's own details; anything else sends none, which the server insists on. */
function pgRequest(fields: ListingFields): Partial<SubmitListingRequest> {
  if (fields.propertyType !== 'pg') return {};
  return {
    pgFor: fields.pgFor,
    pgSuitableFor: fields.pgSuitableFor?.length ? fields.pgSuitableFor : undefined,
    meals: fields.meals?.length ? fields.meals : undefined,
    gateClosesAt: fields.gateClosesAt || undefined,
    guestsAllowed: fields.guestsAllowed,
    pgName: fields.pgName?.trim() || undefined,
    pgRoomOptions: fields.pgRoomOptions,
  };
}
