import type { Executor } from '../../notifications/notifications.repository.js';
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import { withFreshCode } from '../../../platform/database/unique-code.js';
import { ConflictError } from '../../../platform/http/app-error.js';
import { queueFileDeletion } from '../../files/file-deletions.js';
import { citySpellings, inCity } from '../../geo/city-names.js';
import { lockActiveAccount, lockActiveAccounts } from '../../identity/account-lock.js';
import { hasRoomForMedia, lockMediaQuota } from './media-quota.js';
import {
  AWAITING_REVIEW,
  LISTING_PHOTO_TAGS,
  listingDocuments,
  listingMedia,
  listingReports,
  listings,
  shortlistedListings,
  type BedroomSize,
  type LegalDocs,
  type PgRoomOption,
  type VisitAvailability,
} from '../estate.schema.js';
import { MAX_SEARCH_LIMIT, MAX_SEARCH_OFFSET } from './search-query.js';

/** A saved list long enough for any real search; the read stays bounded. */
const MAX_SHORTLIST = 200;

/** A row of cards on a listing page, not a second search. */
const MAX_SIMILAR = 6;

/** What a buyer may still see of a listing they saved: live, or since sold. */
const SHORTLIST_VISIBLE_STATUSES = ['published', 'unavailable'] as const;
/** Gone from search but not taken down: their URL says so instead of a bare 404. */
const STUB_STATUSES = ['paused', 'expired'] as const;
const SELECT_STUB = {
  listingCode: listings.listingCode,
  title: listings.title,
  city: listings.city,
  localityPublic: listings.localityPublic,
  propertyType: listings.propertyType,
  status: listings.status,
};

/** Who a rental is open to; an empty list on a listing means anyone. */
export type TenantKind = 'family' | 'bachelor_men' | 'bachelor_women' | 'company';

type Furnishing = NonNullable<(typeof listings.furnishing.enumValues)[number]>;
export type ListingStatus = (typeof listings.status.enumValues)[number];
export type PossessionStatus = 'ready' | 'under_construction';
/** V6: who shows the property. No assisted showing on BuyNBuild. */
export type ShownBy = 'owner' | 'neighbour' | 'friend_relative' | 'security' | 'tenant' | 'other';

/** Places one search may name. More turns a search into a whole city. */
const MAX_PLACES = 3;

export interface ListingSearch {
  /** Exact counts; 0 is a 1 RK, 4 means four or more. */
  bedrooms?: number[];
  /** YYYY-MM-DD. Listings with no date count as available. */
  availableBy?: string;
  /** Area bounds in sq ft: land by its plot area, anything else by its built-up area. */
  minAreaSqft?: number;
  maxAreaSqft?: number;
  /** At least one photo; floor plans and videos do not count. */
  hasPhotos?: boolean;
  city?: string;
  furnishing?: Furnishing[];
  listedBy?: 'owner';
  /** Any of these seller badges. */
  postedBy?: Array<'owner_unverified' | 'owner_verified' | 'agent' | 'bnb_verified_agent'>;
  /** Only listings published after this: what is new since a saved search was last checked. */
  publishedAfter?: Date;
  /** A listing with room for both kinds of vehicle matches either. */
  parking?: 'two_wheeler' | 'four_wheeler';
  possession?: PossessionStatus;
  verified?: boolean;
  /** Open to this kind of tenant; a listing open to anyone matches every kind. */
  tenant?: TenantKind;
  pets?: boolean;
  nonVeg?: boolean;
  /** PGs for men or for women; one for anyone matches both. */
  pgFor?: 'men' | 'women';
  /** PGs with at least one meal. */
  food?: boolean;
  /** Beds per room, any of which a PG offers. */
  sharing?: number[];
  limit?: number;
  /** Rows to skip, for page 2 onwards. Capped, so a crafted link cannot ask for a deep scan. */
  offset?: number;
  /** Integer paise, matched against whichever price the listing carries. */
  maxPricePaise?: number;
  minPricePaise?: number;
  /** At least this many bathrooms. A listing that did not say matches none. */
  minBathrooms?: number;
  facing?: Facing[];
  /** Sale only in practice: a new property from the builder, or a resale. */
  transactionType?: 'new' | 'resale';
  /** How the owner holds the title; any of these. */
  ownership?: Ownership[];
  /** Amenity keys. `amenitiesMatch` says whether a listing needs all of them or any one. */
  amenities?: string[];
  amenitiesMatch?: 'any' | 'all';
  /** Floor the unit is on; 0 is the ground floor. A listing that did not say is left out once a bound is set. */
  minFloor?: number;
  maxFloor?: number;
  /** Built at most this many years ago; 0 is brand new. */
  maxAgeYears?: number;
  /** Marked RERA approved (land) or gave a RERA number (homes). The number is the poster's word, not checked here. */
  reraApproved?: boolean;
  /** Any of these. A tab is several types: commercial is offices, shops and warehouses. */
  propertyType?: (typeof listings.propertyType.enumValues)[number][];
  purpose?: 'sale' | 'rent';
  /** Free text. Commas separate up to three places, any of which may match. */
  q?: string;
  sort?: 'recent' | 'price_low_high' | 'price_high_low' | 'area_low_high' | 'area_high_low';
}

export type Facing = 'north' | 'south' | 'east' | 'west' | 'north_east' | 'north_west' | 'south_east' | 'south_west';
export type Ownership = 'freehold' | 'leasehold' | 'cooperative_society' | 'power_of_attorney';

export type AreaUnit = 'sqft' | 'sqyd' | 'sqm' | 'acre' | 'hectare' | 'cents' | 'marla' | 'bigha';

/** What a poster may say about a property beyond the basics. All optional. */
export interface ListingDetails {
  amenities?: string[];
  /** Item key to count; the contract allows only the known keys, 1 to 20 each. */
  furnishingItems?: Record<string, number>;
  availableFrom?: string;
  preferredTenants?: TenantKind[];
  nonVegAllowed?: boolean;
  petsAllowed?: boolean;
  isMaintenanceIncluded?: boolean;
  waterSupply?: 'corporation' | 'borewell' | 'both' | 'none';
  hasGatedSecurity?: boolean;
  lockInMonths?: number;
  noticeMonths?: number;
  balconies?: number;
  bathrooms?: number;
  bedrooms?: number;
  builtUpAreaSqft?: number;
  carpetAreaSqft?: number;
  superBuiltUpAreaSqft?: number;
  propertySubtype?: string;
  locatedIn?: string;
  transactionType?: 'new' | 'resale';
  rentMode?: 'rent' | 'lease';
  occupancy?: 'whole' | 'sharing' | 'flatmates';
  areaUnit?: AreaUnit;
  subLocality?: string;
  landmark?: string;
  towerName?: string;
  projectName?: string;
  directions?: string;
  /** Private: the owner's own records, never shown to the public. */
  unitNoPrivate?: string;
  exactAddressPrivate?: string;
  bedroomSizes?: BedroomSize[];
  flooring?: Array<'vitrified_tiles' | 'ceramic_tiles' | 'mosaic' | 'marble' | 'italian_marble' | 'granite' | 'wooden' | 'cement' | 'concrete' | 'polished_concrete' | 'other'>;
  otherRooms?: Array<'pooja' | 'study' | 'servant' | 'store'>;
  overlooking?: Array<'pool' | 'park' | 'club' | 'main_road' | 'other'>;
  priceIncludes?: Array<'plc' | 'car_parking' | 'club_membership'>;
  utilitiesIncluded?: Array<'electricity' | 'water'>;
  rentOffers?: Array<'free_rental_agreement' | 'free_police_verification' | 'zero_brokerage' | 'fifteen_days_rent_off' | 'one_month_rent_off' | 'one_month_deposit' | 'deposit_10_percent_off' | 'deposit_30_percent_off' | 'free_deep_cleaning' | 'free_painting'>;
  kitchenType?: 'modular' | 'semi_modular' | 'regular';
  currentCondition?: 'vacant' | 'rented' | 'own_business' | 'new';
  priceDisplay?: 'fixed' | 'negotiable' | 'onwards' | 'call_for_price';
  maintenancePeriod?: 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'one_time';
  parkingCharges?: 'included' | 'separate';
  paintingCharges?: 'none' | 'as_per_cost' | 'one_month' | 'custom';
  coveredParking?: number;
  openParking?: number;
  brokerageBp?: number;
  membershipChargePaise?: number;
  expectedRentalPaise?: number;
  isUnderLoan?: boolean;
  hasSimilarUnits?: boolean;
  isDepositNegotiable?: boolean;
  noBrokerResponses?: boolean;
  zoneType?: 'industrial' | 'commercial' | 'residential' | 'special_economic_zone' | 'open_spaces' | 'agricultural' | 'transport_communication' | 'public_utilities' | 'other';
  locationHub?: 'it_park' | 'business_park' | 'other';
  buildingType?: 'independent_house' | 'business_park' | 'mall' | 'standalone_building' | 'independent_shop';
  pantry?: 'dry' | 'wet' | 'none';
  electricityConnection?: 'board' | 'solar' | 'both' | 'none';
  sewage?: 'open' | 'underground' | 'none';
  foodCharges?: 'included' | 'per_meal' | 'fixed_monthly';
  pgManagedBy?: 'landlord' | 'caretaker' | 'professional';
  flatmateRoomType?: 'private_room' | 'shared_room';
  locatedNear?: Array<'entrance' | 'elevator' | 'stairs'>;
  constructionTypes?: Array<'shed' | 'rooms' | 'washroom' | 'other'>;
  weekendMeals?: Array<'breakfast' | 'lunch' | 'dinner'>;
  pgRentIncludes?: Array<'laundry' | 'electricity' | 'water' | 'wifi' | 'housekeeping' | 'dth'>;
  commonAreas?: Array<'living_room' | 'kitchen' | 'dining_hall' | 'study_room' | 'breakout_room'>;
  allowedInHouse?: Array<'smoking' | 'drinking' | 'pets' | 'visitors' | 'party'>;
  pgServices?: Array<'laundry' | 'room_cleaning' | 'warden'>;
  flatmateRoomFeatures?: Array<'attached_bathroom' | 'ac' | 'balcony'>;
  idealFor?: string[];
  currentBusiness?: string[];
  seatsMin?: number;
  seatsMax?: number;
  cabins?: number;
  meetingRooms?: number;
  passengerLifts?: number;
  serviceLifts?: number;
  staircases?: number;
  privateWashrooms?: number;
  sharedWashrooms?: number;
  entranceWidthFt?: number;
  ceilingHeightFt?: number;
  floorsAllowed?: number;
  openSides?: number;
  roadWidthFt?: number;
  leaseDurationYears?: number;
  leaseYearsRemaining?: number;
  pgTotalBeds?: number;
  pgNoticeDays?: number;
  pgLockInDays?: number;
  plotLengthFt?: number;
  plotBreadthFt?: number;
  expectedRoiBp?: number;
  rentEscalationBp?: number;
  currentLeaseRentPaise?: number;
  foodChargePaise?: number;
  moveInChargePaise?: number;
  electricityChargePaise?: number;
  willModifyInteriors?: boolean;
  isCornerProperty?: boolean;
  isMainRoadFacing?: boolean;
  hasFireNoc?: boolean;
  hasOccupancyCertificate?: boolean;
  isPreLeased?: boolean;
  isDgUpsIncluded?: boolean;
  isManagerOnSite?: boolean;
  isAllInclusivePrice?: boolean;
  isTaxExcluded?: boolean;
  bookingAmountPaise?: number;
  annualDuesPaise?: number;
  facing?: string;
  ownershipType?: string;
  furnishing?: Furnishing;
  isPriceNegotiable?: boolean;
  maintenancePaise?: number;
  parking?: string;
  plotAreaSqft?: number;
  possessionStatus?: PossessionStatus;
  /** Trimmed and upper-cased by the service; null clears it on an edit. */
  reraNumber?: string | null;
  /** Owners only; private. */
  isExclusive?: boolean;
  shareWithAgents?: boolean;
  visitAvailability?: VisitAvailability | null;
  shownBy?: ShownBy | null;
  /** Normalised +91… by the service; private. */
  secondaryPhone?: string | null;
  legalDocs?: LegalDocs | null;
  /** Plot or land only; null clears it, on any kind. */
  reraApproved?: boolean | null;
  pgFor?: 'men' | 'women' | 'anyone';
  pgSuitableFor?: Array<'students' | 'working'>;
  meals?: Array<'breakfast' | 'lunch' | 'dinner'>;
  /** HH:MM. */
  gateClosesAt?: string;
  guestsAllowed?: boolean;
  pgName?: string;
  pgRoomOptions?: PgRoomOption[];
  propertyAgeYears?: number;
  propertyFloor?: number;
  securityDepositPaise?: number;
  totalFloors?: number;
}

/** What a poster may correct after posting. Every field optional. */
export interface ListingEdit extends ListingDetails {
  city?: string;
  description?: string;
  /** Already normalised; null removes it. */
  videoUrl?: string | null;
  localityPublic?: string;
  monthlyRentPaise?: number;
  pincode?: string;
  /** Null removes the point; the two always travel together. */
  latitude?: number | null;
  longitude?: number | null;
  propertyType?: (typeof listings.propertyType.enumValues)[number];
  salePricePaise?: number;
  state?: string;
  title?: string;
}

export interface NewListing extends ListingDetails {
  city: string;
  description?: string;
  videoUrl?: string;
  localityPublic: string;
  monthlyRentPaise?: number;
  pincode?: string;
  latitude?: number;
  longitude?: number;
  postedByUserId: string;
  propertyType: (typeof listings.propertyType.enumValues)[number];
  purpose: 'sale' | 'rent';
  relationship: (typeof listings.relationship.enumValues)[number];
  referralCode?: string;
  /** Published unless it is a draft, or an agent's listing waiting for an admin. */
  status?: 'draft' | 'published' | 'pending_review';
  salePricePaise?: number;
  state: string;
  title: string;
}


/**
 * Whether the poster's agent application was approved by staff review.
 *
 * A deliberate, read-only exception to the one-schema rule: estate reads one
 * status column of identity.agent_applications, keyed by the poster's user id
 * (the users FK it already holds). Doing this through the identity service
 * would make "verified agents" unfilterable in SQL, so search totals and
 * pages would be wrong. The listing's `relationship` is typed by the poster
 * and proves nothing; only this review does.
 */
const APPROVED_AGENT = sql<boolean>`exists (
  select 1 from identity.agent_applications aa
  where aa.user_id = ${listings.postedByUserId} and aa.status = 'approved'
)`;

/**
 * Approved, and designated a Buy N Build Verified Agent by staff. Lapses with
 * the approval, since both are read together.
 */
const BNB_VERIFIED_AGENT = sql<boolean>`exists (
  select 1 from identity.agent_applications aa
  where aa.user_id = ${listings.postedByUserId}
    and aa.status = 'approved'
    and aa.bnb_verified_at is not null
)`;

/**
 * The poster as the public sees them (decided 2026-11-02): an approved agent's
 * business name, otherwise first name and last initial, "Ramesh K.". Read via
 * the users FK, as the module rule allows; never the phone.
 */
const SELLER_NAME = sql<string | null>`coalesce(
  case when ${listings.relationship} <> 'owner' then (
    select nullif(trim(aa.wizard_data -> 'professional' ->> 'publicDisplayName'), '')
    from identity.agent_applications aa
    where aa.user_id = ${listings.postedByUserId} and aa.status = 'approved'
  ) end,
  (
    select nullif(trim(
      split_part(trim(u.full_name), ' ', 1) ||
      coalesce(' ' || nullif(upper(left(regexp_replace(trim(u.full_name), '^\\S+\\s*', ''), 1)), '') || '.', '')
    ), '')
    from identity.users u
    where u.id = ${listings.postedByUserId}
  )
)`;

/**
 * Whether the poster verified their identity with DigiLocker. The same narrow,
 * read-only exception as APPROVED_AGENT: one row of
 * identity.identity_verifications keyed by the poster's user id, read in SQL
 * so the verified-owner filter keeps search totals and pages right.
 */
const VERIFIED_PERSON = sql<boolean>`exists (
  select 1 from identity.identity_verifications iv
  where iv.user_id = ${listings.postedByUserId}
)`;

/**
 * The only columns a stranger may see.
 *
 * Shared by search and by the single-listing read so the two can never drift
 * into exposing different fields. Deliberately absent: postedByUserId,
 * exactAddressPrivate, referralCode and anything else that identifies the
 * seller or locates the property precisely.
 */
export const SELECT_PUBLIC = {
  id: listings.id,
  listingCode: listings.listingCode,
  title: listings.title,
  description: listings.description,
  videoUrl: listings.videoUrl,
  purpose: listings.purpose,
  propertyType: listings.propertyType,
  localityPublic: listings.localityPublic,
  city: listings.city,
  state: listings.state,
  pincode: listings.pincode,
  // The pinned point, exact: the owner chose a precise public pin (2026-11-01).
  // The written address and the phone number stay private.
  latitude: listings.latitude,
  longitude: listings.longitude,
  bedrooms: listings.bedrooms,
  bathrooms: listings.bathrooms,
  balconies: listings.balconies,
  builtUpAreaSqft: listings.builtUpAreaSqft,
  carpetAreaSqft: listings.carpetAreaSqft,
  superBuiltUpAreaSqft: listings.superBuiltUpAreaSqft,
  propertySubtype: listings.propertySubtype,
  locatedIn: listings.locatedIn,
  transactionType: listings.transactionType,
  rentMode: listings.rentMode,
  occupancy: listings.occupancy,
  areaUnit: listings.areaUnit,
  // Street-level place only; the flat number and written address stay private.
  subLocality: listings.subLocality,
  landmark: listings.landmark,
  towerName: listings.towerName,
  projectName: listings.projectName,
  directions: listings.directions,
  bedroomSizes: listings.bedroomSizes,
  flooring: listings.flooring,
  otherRooms: listings.otherRooms,
  overlooking: listings.overlooking,
  priceIncludes: listings.priceIncludes,
  utilitiesIncluded: listings.utilitiesIncluded,
  rentOffers: listings.rentOffers,
  kitchenType: listings.kitchenType,
  currentCondition: listings.currentCondition,
  priceDisplay: listings.priceDisplay,
  maintenancePeriod: listings.maintenancePeriod,
  parkingCharges: listings.parkingCharges,
  paintingCharges: listings.paintingCharges,
  coveredParking: listings.coveredParking,
  openParking: listings.openParking,
  brokerageBp: listings.brokerageBp,
  membershipChargePaise: listings.membershipChargePaise,
  expectedRentalPaise: listings.expectedRentalPaise,
  isUnderLoan: listings.isUnderLoan,
  hasSimilarUnits: listings.hasSimilarUnits,
  isDepositNegotiable: listings.isDepositNegotiable,
  zoneType: listings.zoneType,
  locationHub: listings.locationHub,
  buildingType: listings.buildingType,
  pantry: listings.pantry,
  electricityConnection: listings.electricityConnection,
  sewage: listings.sewage,
  foodCharges: listings.foodCharges,
  pgManagedBy: listings.pgManagedBy,
  flatmateRoomType: listings.flatmateRoomType,
  locatedNear: listings.locatedNear,
  constructionTypes: listings.constructionTypes,
  weekendMeals: listings.weekendMeals,
  pgRentIncludes: listings.pgRentIncludes,
  commonAreas: listings.commonAreas,
  allowedInHouse: listings.allowedInHouse,
  pgServices: listings.pgServices,
  flatmateRoomFeatures: listings.flatmateRoomFeatures,
  idealFor: listings.idealFor,
  currentBusiness: listings.currentBusiness,
  seatsMin: listings.seatsMin,
  seatsMax: listings.seatsMax,
  cabins: listings.cabins,
  meetingRooms: listings.meetingRooms,
  passengerLifts: listings.passengerLifts,
  serviceLifts: listings.serviceLifts,
  staircases: listings.staircases,
  privateWashrooms: listings.privateWashrooms,
  sharedWashrooms: listings.sharedWashrooms,
  entranceWidthFt: listings.entranceWidthFt,
  ceilingHeightFt: listings.ceilingHeightFt,
  floorsAllowed: listings.floorsAllowed,
  openSides: listings.openSides,
  roadWidthFt: listings.roadWidthFt,
  leaseDurationYears: listings.leaseDurationYears,
  leaseYearsRemaining: listings.leaseYearsRemaining,
  pgTotalBeds: listings.pgTotalBeds,
  pgNoticeDays: listings.pgNoticeDays,
  pgLockInDays: listings.pgLockInDays,
  plotLengthFt: listings.plotLengthFt,
  plotBreadthFt: listings.plotBreadthFt,
  expectedRoiBp: listings.expectedRoiBp,
  rentEscalationBp: listings.rentEscalationBp,
  currentLeaseRentPaise: listings.currentLeaseRentPaise,
  foodChargePaise: listings.foodChargePaise,
  moveInChargePaise: listings.moveInChargePaise,
  electricityChargePaise: listings.electricityChargePaise,
  willModifyInteriors: listings.willModifyInteriors,
  isCornerProperty: listings.isCornerProperty,
  isMainRoadFacing: listings.isMainRoadFacing,
  hasFireNoc: listings.hasFireNoc,
  hasOccupancyCertificate: listings.hasOccupancyCertificate,
  isPreLeased: listings.isPreLeased,
  isDgUpsIncluded: listings.isDgUpsIncluded,
  isManagerOnSite: listings.isManagerOnSite,
  isAllInclusivePrice: listings.isAllInclusivePrice,
  isTaxExcluded: listings.isTaxExcluded,
  bookingAmountPaise: listings.bookingAmountPaise,
  annualDuesPaise: listings.annualDuesPaise,
  plotAreaSqft: listings.plotAreaSqft,
  furnishing: listings.furnishing,
  propertyAgeYears: listings.propertyAgeYears,
  totalFloors: listings.totalFloors,
  propertyFloor: listings.propertyFloor,
  facing: listings.facing,
  ownershipType: listings.ownershipType,
  parking: listings.parking,
  amenities: listings.amenities,
  furnishingItems: listings.furnishingItems,
  salePricePaise: listings.salePricePaise,
  monthlyRentPaise: listings.monthlyRentPaise,
  maintenancePaise: listings.maintenancePaise,
  securityDepositPaise: listings.securityDepositPaise,
  isPriceNegotiable: listings.isPriceNegotiable,
  availableFrom: listings.availableFrom,
  preferredTenants: listings.preferredTenants,
  nonVegAllowed: listings.nonVegAllowed,
  petsAllowed: listings.petsAllowed,
  isMaintenanceIncluded: listings.isMaintenanceIncluded,
  waterSupply: listings.waterSupply,
  hasGatedSecurity: listings.hasGatedSecurity,
  lockInMonths: listings.lockInMonths,
  noticeMonths: listings.noticeMonths,
  possessionStatus: listings.possessionStatus,
  reraNumber: listings.reraNumber,
  // Never isExclusive, shownBy or secondaryPhone here: search, similar and the public page read this.
  shareWithAgents: listings.shareWithAgents,
  visitAvailability: listings.visitAvailability,
  legalDocs: listings.legalDocs,
  reraApproved: listings.reraApproved,
  pgFor: listings.pgFor,
  pgSuitableFor: listings.pgSuitableFor,
  meals: listings.meals,
  gateClosesAt: listings.gateClosesAt,
  guestsAllowed: listings.guestsAllowed,
  pgName: listings.pgName,
  pgRoomOptions: listings.pgRoomOptions,
  // Owner, agent or builder — read as a category, never as who posted it.
  relationship: listings.relationship,
  postedByVerifiedOwner: sql<boolean>`(${listings.relationship} = 'owner' and ${VERIFIED_PERSON})`,
  postedByApprovedAgent: APPROVED_AGENT,
  sellerName: sql<string | null>`(${SELLER_NAME})`,
  sellerSince: sql<string | null>`(select u.created_at from identity.users u where u.id = ${listings.postedByUserId})`,
  postedByBnbVerifiedAgent: sql<boolean>`(${listings.relationship} <> 'owner' and ${BNB_VERIFIED_AGENT})`,
  isVerified: listings.isVerified,
  // Published or unavailable — the detail page reads this to say whether the
  // property is still going. Search never asks: it selects published only.
  status: listings.status,
  publishedAt: listings.publishedAt,
  // The cover photo, chosen by a partial unique index so a listing can only
  // ever have one. Left-joined, so a listing with no photos still appears.
  coverImageUrl: listingMedia.url,
};

/** Media served as an image at /v1/listings/photos/{id}. */
export type ImageKind = 'photo' | 'floor_plan';
const IMAGE_KINDS: ImageKind[] = ['photo', 'floor_plan'];
export type PhotoTag = (typeof LISTING_PHOTO_TAGS)[number];

/** A photo or floor plan as the public sees it. */
const SELECT_IMAGE = {
  id: listingMedia.id,
  url: listingMedia.url,
  isCover: listingMedia.isCover,
  kind: sql<ImageKind>`${listingMedia.kind}`,
  tag: sql<PhotoTag | null>`${listingMedia.tag}`,
};

// Removal clears is_cover, so the cover is always a live photo.
export const COVER_PHOTO_JOIN = and(
  eq(listingMedia.isCover, true),
  eq(listingMedia.kind, 'photo'),
);

const SELECT_LISTING = {
  id: listings.id,
  isVerified: listings.isVerified,
  listingCode: listings.listingCode,
  title: listings.title,
  purpose: listings.purpose,
  propertyType: listings.propertyType,
  status: listings.status,
  localityPublic: listings.localityPublic,
  city: listings.city,
  state: listings.state,
  pincode: listings.pincode,
  latitude: listings.latitude,
  longitude: listings.longitude,
  furnishing: listings.furnishing,
  furnishingItems: listings.furnishingItems,
  salePricePaise: listings.salePricePaise,
  monthlyRentPaise: listings.monthlyRentPaise,
  referralCode: listings.referralCode,
  reviewerFeedback: listings.reviewerFeedback,
  createdAt: listings.createdAt,
  postedByUserId: listings.postedByUserId,
  reviewedAt: listings.reviewedAt,
  confirmedAt: listings.confirmedAt,
  expiryRemindedAt: listings.expiryRemindedAt,
  possessionStatus: listings.possessionStatus,
  reraNumber: listings.reraNumber,
};

/** A live listing expires this many days after its owner last confirmed it (decision C4). */
export const LISTING_EXPIRY_DAYS = 60;
/** The reminder goes this many days before, and expiry waits at least this long after it. */
export const EXPIRY_NOTICE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

/** Set on every move back to live: a new 60 days, with no reminder yet. */
export function freshPeriod() {
  return { confirmedAt: new Date(), expiryRemindedAt: null };
}

/** Live, at day 53 or later, and not yet reminded this period. */
const remindable = (now: Date) =>
  and(
    eq(listings.status, 'published'),
    lte(listings.confirmedAt, daysBefore(now, LISTING_EXPIRY_DAYS - EXPIRY_NOTICE_DAYS)),
    or(isNull(listings.expiryRemindedAt), sql`${listings.expiryRemindedAt} < ${listings.confirmedAt}`),
  );

/** Live, at day 60 or later, and reminded this period at least 7 days ago. */
const expirable = (now: Date) =>
  and(
    eq(listings.status, 'published'),
    lte(listings.confirmedAt, daysBefore(now, LISTING_EXPIRY_DAYS)),
    sql`${listings.expiryRemindedAt} > ${listings.confirmedAt}`,
    lte(listings.expiryRemindedAt, daysBefore(now, EXPIRY_NOTICE_DAYS)),
  );

export type ExpiryStep = 'remind' | 'expire';
export type ExpiringListing = {
  postedByUserId: string;
  listingCode: string;
  title: string;
  confirmedAt: Date;
};

/** The seller-badge filters, any of them. */
function postedByMatch(kinds: ListingSearch['postedBy']): SQL | undefined {
  if (!kinds?.length) return undefined;
  const each = kinds.map((kind) => {
    if (kind === 'owner_unverified') return and(eq(listings.relationship, 'owner'), sql`not ${VERIFIED_PERSON}`);
    if (kind === 'owner_verified') return and(eq(listings.relationship, 'owner'), VERIFIED_PERSON);
    if (kind === 'bnb_verified_agent') return and(ne(listings.relationship, 'owner'), BNB_VERIFIED_AGENT);
    // Designated agents carry their own badge and filter. Without it, approved or not, an agent is just an agent.
    return and(ne(listings.relationship, 'owner'), sql`not ${BNB_VERIFIED_AGENT}`);
  });
  return or(...each);
}

/** Media sent in pieces and played with byte ranges: one of each per listing. */
export type StreamedMediaKind = 'video' | 'voice_over';
export type MediaKind = ImageKind | StreamedMediaKind;
const MEDIA_KINDS: MediaKind[] = ['photo', 'floor_plan', 'video', 'voice_over'];

/** What counts towards a poster's cap: anything still theirs to finish or show. Taken down, expired and archived do not. */
const CAPPED_STATUSES = ['draft', 'pending_review', 'under_review', 'published', 'changes_required', 'paused', 'unavailable'] as const;

/** For this long after a take-down, or after deleting a listing hidden by reports, the poster's next listing is checked first. */
export const TAKE_DOWN_LOOKBACK_DAYS = 30;

/** Written when a poster deletes a listing hidden by reports, so delete-and-repost does not skip the review. */
const DELETED_WHILE_HIDDEN = 'listing.deleted_while_hidden';

/** Reads the audit log as requirements' number cap does; estate writes this entry itself, in deleteOwned. */
const recentlyTakenDown = (userId: string) => sql<boolean>`(
  exists (
    select 1 from estate.listings l
    where l.posted_by_user_id = ${userId} and l.status = 'rejected'
      and l.reviewed_at > now() - make_interval(days => ${TAKE_DOWN_LOOKBACK_DAYS})
  )
  or exists (
    select 1 from audit.entries e
    where e.actor_user_id = ${userId} and e.action = ${DELETED_WHILE_HIDDEN}
      and e.created_at > now() - make_interval(days => ${TAKE_DOWN_LOOKBACK_DAYS})
  )
)`;

/** True when the patch gives any of these columns a different value. In an UPDATE's SET, a column is the old value. */
function changesAny(pairs: ReadonlyArray<readonly [AnyPgColumn, unknown]>): SQL {
  const changed = pairs
    .filter(([, value]) => value !== undefined)
    .map(([column, value]) => sql`${column} is distinct from ${value}`);
  return changed.length === 0 ? sql`false` : sql`(${sql.join(changed, sql` or `)})`;
}

/**
 * An agent's or builder's live listing that changes in substance waits for an
 * admin again, as it did when first posted; an owner's stays live and is
 * reviewed afterwards (decided 2026-12-11). `anyRelationship` reviews an
 * owner's too: one posted as the owner by an account now an agent or builder. One paused, sold or expired keeps
 * its state: any change clears `reviewed_at`, and moveStatus sends it to review
 * rather than back live.
 */
const backToReviewIf = (changed: SQL, anyRelationship = false) => sql`case
  when ${anyRelationship ? sql`true` : sql`${listings.relationship} <> 'owner'`} and ${listings.status} = 'published' and ${changed}
  then 'pending_review'::estate.listing_status else ${listings.status} end`;

export class EstateRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * With a cap, the poster's listings are counted and the new one written
   * under one per-poster lock, so two posts at once cannot both slip under it.
   * A listing meant to go live waits for review instead when the poster had
   * one taken down lately.
   */
  async create(input: NewListing, cap?: number) {
    return this.database.transaction(async (tx) => {
      if (cap !== undefined) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`listings:${input.postedByUserId}`}, 0))`);
        const [held] = await tx
          .select({ value: count() })
          .from(listings)
          .where(and(eq(listings.postedByUserId, input.postedByUserId), inArray(listings.status, CAPPED_STATUSES)));
        if ((held?.value ?? 0) >= cap) {
          throw new ConflictError(
            'LISTING_LIMIT_REACHED',
            `You can have up to ${cap} listings and drafts at once. Delete one you no longer need first.`,
          );
        }
      }
      let status = input.status ?? 'published';
      if (status === 'published') {
        const { rows } = await tx.execute<{ held: boolean }>(sql`select ${recentlyTakenDown(input.postedByUserId)} as held`);
        if (rows[0]?.held) status = 'pending_review';
      }
      return this.insertListing(tx, { ...input, status });
    });
  }

  private async insertListing(tx: Pick<NodePgDatabase, 'insert'>, input: NewListing) {
    return withFreshCode('PROP', async (listingCode) => {
      const [row] = await tx
        .insert(listings)
        .values({
          title: input.title,
          description: input.description ?? '',
          videoUrl: input.videoUrl,
          purpose: input.purpose,
          propertyType: input.propertyType,
          localityPublic: input.localityPublic,
          city: input.city,
          state: input.state,
          pincode: input.pincode,
          latitude: input.latitude,
          longitude: input.longitude,
          postedByUserId: input.postedByUserId,
          relationship: input.relationship,
          referralCode: input.referralCode,
          // Generated here rather than by the client: a caller-supplied code
          // could collide with, or impersonate, an existing listing.
          listingCode,
          // An owner is live immediately and reviewed afterwards: `reviewedAt`
          // staying null is what marks it as not yet checked. A draft, or an
          // agent's listing waiting for an admin, has no publish date yet.
          status: input.status ?? 'published',
          publishedAt: (input.status ?? 'published') === 'published' ? new Date() : null,
          // The columns are bigint-mode, so drizzle wants a BigInt rather than a
          // string. Money stays integer paise either way.
          salePricePaise:
            input.salePricePaise === undefined ? undefined : BigInt(input.salePricePaise),
          monthlyRentPaise:
            input.monthlyRentPaise === undefined ? undefined : BigInt(input.monthlyRentPaise),
          maintenancePaise:
            input.maintenancePaise === undefined ? undefined : BigInt(input.maintenancePaise),
          securityDepositPaise:
            input.securityDepositPaise === undefined ? undefined : BigInt(input.securityDepositPaise),
          bedrooms: input.bedrooms,
          bathrooms: input.bathrooms,
          balconies: input.balconies,
          builtUpAreaSqft: input.builtUpAreaSqft,
          carpetAreaSqft: input.carpetAreaSqft,
          superBuiltUpAreaSqft: input.superBuiltUpAreaSqft,
          propertySubtype: input.propertySubtype,
          locatedIn: input.locatedIn,
          transactionType: input.transactionType,
          rentMode: input.rentMode,
          occupancy: input.occupancy,
          areaUnit: input.areaUnit,
          subLocality: input.subLocality,
          landmark: input.landmark,
          towerName: input.towerName,
          projectName: input.projectName,
          directions: input.directions,
          unitNoPrivate: input.unitNoPrivate,
          exactAddressPrivate: input.exactAddressPrivate,
          bedroomSizes: input.bedroomSizes,
          flooring: input.flooring,
          otherRooms: input.otherRooms,
          overlooking: input.overlooking,
          priceIncludes: input.priceIncludes,
          utilitiesIncluded: input.utilitiesIncluded,
          rentOffers: input.rentOffers,
          kitchenType: input.kitchenType,
          currentCondition: input.currentCondition,
          priceDisplay: input.priceDisplay,
          maintenancePeriod: input.maintenancePeriod,
          parkingCharges: input.parkingCharges,
          paintingCharges: input.paintingCharges,
          coveredParking: input.coveredParking,
          openParking: input.openParking,
          brokerageBp: input.brokerageBp,
          membershipChargePaise: input.membershipChargePaise,
          expectedRentalPaise: input.expectedRentalPaise,
          isUnderLoan: input.isUnderLoan,
          hasSimilarUnits: input.hasSimilarUnits,
          isDepositNegotiable: input.isDepositNegotiable,
          noBrokerResponses: input.noBrokerResponses,
          zoneType: input.zoneType,
          locationHub: input.locationHub,
          buildingType: input.buildingType,
          pantry: input.pantry,
          electricityConnection: input.electricityConnection,
          sewage: input.sewage,
          foodCharges: input.foodCharges,
          pgManagedBy: input.pgManagedBy,
          flatmateRoomType: input.flatmateRoomType,
          locatedNear: input.locatedNear,
          constructionTypes: input.constructionTypes,
          weekendMeals: input.weekendMeals,
          pgRentIncludes: input.pgRentIncludes,
          commonAreas: input.commonAreas,
          allowedInHouse: input.allowedInHouse,
          pgServices: input.pgServices,
          flatmateRoomFeatures: input.flatmateRoomFeatures,
          idealFor: input.idealFor,
          currentBusiness: input.currentBusiness,
          seatsMin: input.seatsMin,
          seatsMax: input.seatsMax,
          cabins: input.cabins,
          meetingRooms: input.meetingRooms,
          passengerLifts: input.passengerLifts,
          serviceLifts: input.serviceLifts,
          staircases: input.staircases,
          privateWashrooms: input.privateWashrooms,
          sharedWashrooms: input.sharedWashrooms,
          entranceWidthFt: input.entranceWidthFt,
          ceilingHeightFt: input.ceilingHeightFt,
          floorsAllowed: input.floorsAllowed,
          openSides: input.openSides,
          roadWidthFt: input.roadWidthFt,
          leaseDurationYears: input.leaseDurationYears,
          leaseYearsRemaining: input.leaseYearsRemaining,
          pgTotalBeds: input.pgTotalBeds,
          pgNoticeDays: input.pgNoticeDays,
          pgLockInDays: input.pgLockInDays,
          plotLengthFt: input.plotLengthFt,
          plotBreadthFt: input.plotBreadthFt,
          expectedRoiBp: input.expectedRoiBp,
          rentEscalationBp: input.rentEscalationBp,
          currentLeaseRentPaise: input.currentLeaseRentPaise,
          foodChargePaise: input.foodChargePaise,
          moveInChargePaise: input.moveInChargePaise,
          electricityChargePaise: input.electricityChargePaise,
          willModifyInteriors: input.willModifyInteriors,
          isCornerProperty: input.isCornerProperty,
          isMainRoadFacing: input.isMainRoadFacing,
          hasFireNoc: input.hasFireNoc,
          hasOccupancyCertificate: input.hasOccupancyCertificate,
          isPreLeased: input.isPreLeased,
          isDgUpsIncluded: input.isDgUpsIncluded,
          isManagerOnSite: input.isManagerOnSite,
          isAllInclusivePrice: input.isAllInclusivePrice,
          isTaxExcluded: input.isTaxExcluded,
          bookingAmountPaise: input.bookingAmountPaise,
          annualDuesPaise: input.annualDuesPaise,
          plotAreaSqft: input.plotAreaSqft,
          furnishing: input.furnishing,
          propertyAgeYears: input.propertyAgeYears,
          totalFloors: input.totalFloors,
          propertyFloor: input.propertyFloor,
          facing: input.facing,
          ownershipType: input.ownershipType,
          parking: input.parking,
          amenities: input.amenities,
          furnishingItems: input.furnishingItems,
          isPriceNegotiable: input.isPriceNegotiable,
          availableFrom: input.availableFrom,
          preferredTenants: input.preferredTenants,
          nonVegAllowed: input.nonVegAllowed,
          petsAllowed: input.petsAllowed,
          isMaintenanceIncluded: input.isMaintenanceIncluded,
          waterSupply: input.waterSupply,
          hasGatedSecurity: input.hasGatedSecurity,
          lockInMonths: input.lockInMonths,
          noticeMonths: input.noticeMonths,
          possessionStatus: input.possessionStatus,
          reraNumber: input.reraNumber,
          isExclusive: input.isExclusive,
          shareWithAgents: input.shareWithAgents,
          visitAvailability: input.visitAvailability,
          shownBy: input.shownBy,
          secondaryPhone: input.secondaryPhone,
          legalDocs: input.legalDocs,
          reraApproved: input.reraApproved,
          pgFor: input.pgFor,
          pgSuitableFor: input.pgSuitableFor,
          meals: input.meals,
          gateClosesAt: input.gateClosesAt,
          guestsAllowed: input.guestsAllowed,
          pgName: input.pgName,
          pgRoomOptions: input.pgRoomOptions,
        })
        .onConflictDoNothing({ target: listings.listingCode })
        .returning(SELECT_LISTING);
      return row;
    });
  }

  /**
   * Published listings, for the public marketplace.
   *
   * The selected columns are the whole security story here. This is the one
   * query in the module that answers an unauthenticated stranger, so it must
   * never reach for exactAddressPrivate, postedByUserId or anything that
   * identifies the seller — a public browse endpoint that leaks a home address
   * is worse than no browse endpoint.
   */
  async searchPublished(filters: ListingSearch) {
    // Sale and rent listings price in different columns, so both the filter
    // and the ordering have to coalesce them — otherwise every rental looks
    // free and falls into every budget band.
    const price = sql`coalesce(${listings.salePricePaise}, ${listings.monthlyRentPaise})`;
    /**
     * The area a buyer means: land by its plot, a home or shop by its built-up
     * area. A villa gives both, and its plot is not its size.
     */
    const area = sql`case when ${listings.propertyType} in ('plot', 'agricultural')
      then ${listings.plotAreaSqft}
      else coalesce(${listings.builtUpAreaSqft}, ${listings.superBuiltUpAreaSqft}, ${listings.carpetAreaSqft}, ${listings.plotAreaSqft}) end`;

    const where = and(
      eq(listings.status, 'published'),
      /**
       * A place matches on what the seller typed OR on the district its
       * pincode belongs to.
       *
       * The location picker offers districts from the India Post dataset, and
       * a seller types the city they live in. "Hubballi" is a city inside
       * "Dharwad" district, so a buyer choosing Dharwad found nothing — eight
       * live listings, all invisible. Matching both readings is what makes the
       * picker and the listings agree without forcing either to lie. inCity
       * also knows the city's other names: "Bengaluru" is two districts.
       *
       * The district's pincodes are looked up once, as an array, rather than
       * per listing. That lets Postgres answer both halves from indexes
       * (listings_city_trgm_idx OR listings_pincode_idx) instead of reading
       * every published listing: 55 ms → 6 ms for a city at 20,000 listings.
       */
      filters.city ? inCity(listings.city, listings.pincode, filters.city) : undefined,
      filters.purpose ? eq(listings.purpose, filters.purpose) : undefined,
      filters.propertyType?.length ? inArray(listings.propertyType, filters.propertyType) : undefined,
      textMatch(filters.q),
      filters.minPricePaise === undefined ? undefined : sql`${price} >= ${filters.minPricePaise}`,
      filters.maxPricePaise === undefined ? undefined : sql`${price} <= ${filters.maxPricePaise}`,
      bedroomsMatch(filters.bedrooms),
      filters.furnishing?.length ? inArray(listings.furnishing, filters.furnishing) : undefined,
      filters.minBathrooms === undefined ? undefined : gte(listings.bathrooms, filters.minBathrooms),
      filters.facing?.length ? inArray(listings.facing, filters.facing) : undefined,
      filters.transactionType ? eq(listings.transactionType, filters.transactionType) : undefined,
      filters.ownership?.length ? inArray(listings.ownershipType, filters.ownership) : undefined,
      amenitiesMatch(filters.amenities, filters.amenitiesMatch),
      filters.minFloor === undefined ? undefined : gte(listings.propertyFloor, filters.minFloor),
      filters.maxFloor === undefined ? undefined : lte(listings.propertyFloor, filters.maxFloor),
      filters.maxAgeYears === undefined ? undefined : lte(listings.propertyAgeYears, filters.maxAgeYears),
      // Plots and land are marked approved; homes give a registration number. Either counts.
      filters.reraApproved ? or(eq(listings.reraApproved, true), isNotNull(listings.reraNumber)) : undefined,
      filters.possession ? eq(listings.possessionStatus, filters.possession) : undefined,
      filters.parking ? inArray(listings.parking, [filters.parking, 'both']) : undefined,
      filters.listedBy === 'owner' ? eq(listings.relationship, 'owner') : undefined,
      filters.verified ? eq(listings.isVerified, true) : undefined,
      postedByMatch(filters.postedBy),
      filters.publishedAfter ? gt(listings.publishedAt, filters.publishedAfter) : undefined,
      filters.tenant
        ? sql`(cardinality(${listings.preferredTenants}) = 0 or ${filters.tenant} = any(${listings.preferredTenants}))`
        : undefined,
      filters.pets ? eq(listings.petsAllowed, true) : undefined,
      filters.nonVeg ? eq(listings.nonVegAllowed, true) : undefined,
      filters.pgFor ? inArray(listings.pgFor, [filters.pgFor, 'anyone']) : undefined,
      filters.food ? sql`cardinality(${listings.meals}) > 0` : undefined,
      filters.sharing?.length
        ? or(...filters.sharing.map((beds) => sql`${listings.pgRoomOptions} @> ${JSON.stringify([{ sharing: beds }])}::jsonb`))
        : undefined,
      // No date given means the poster did not restrict it — treated as
      // available rather than hidden from every "available now" search.
      filters.availableBy
        ? or(isNull(listings.availableFrom), lte(listings.availableFrom, filters.availableBy))
        : undefined,
      filters.minAreaSqft === undefined ? undefined : sql`${area} >= ${filters.minAreaSqft}`,
      filters.maxAreaSqft === undefined ? undefined : sql`${area} <= ${filters.maxAreaSqft}`,
      // listing_media_listing_idx makes this one index probe per listing.
      filters.hasPhotos
        ? sql`exists (select 1 from ${listingMedia} where ${listingMedia.listingId} = ${listings.id} and ${listingMedia.kind} = 'photo' and ${listingMedia.removedAt} is null)`
        : undefined,
    );

    const orderBy =
      filters.sort === 'price_low_high'
        ? asc(price)
        : filters.sort === 'price_high_low'
          ? desc(price)
          : filters.sort === 'area_low_high'
            ? sql`${area} asc nulls last`
            : filters.sort === 'area_high_low'
              ? sql`${area} desc nulls last`
              : desc(listings.publishedAt);

    // The page is chosen from ids alone, so the cover join and the poster's
    // details are read for the rows shown, not for every match that is sorted.
    const page = this.database
      .select({ id: listings.id })
      .from(listings)
      .where(where)
      // The id breaks ties, so equal prices come back in one order on every
      // request and a listing cannot fall between two pages.
      .orderBy(orderBy, asc(listings.id))
      // Clamped again here: a negative LIMIT or OFFSET is a Postgres error, not an empty page.
      .limit(Math.max(1, Math.min(Math.trunc(filters.limit ?? 24), MAX_SEARCH_LIMIT)))
      .offset(Math.max(0, Math.min(Math.trunc(filters.offset ?? 0), MAX_SEARCH_OFFSET)));

    const [rows, [totals]] = await Promise.all([
      this.database
        .select(SELECT_PUBLIC)
        .from(listings)
        .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
        .where(inArray(listings.id, page))
        .orderBy(orderBy, asc(listings.id)),
      this.database.select({ value: count() }).from(listings).where(where),
    ]);

    return { rows, total: totals?.value ?? 0 };
  }

  /**
   * One published listing, by code, in the same public shape as search.
   *
   * A taken-down or still-unpublished listing simply is not found, which is
   * also why this filters on status rather than letting the caller decide:
   * a 404 does not confirm that a hidden listing exists.
   */
  /** The poster's own listing in any status, with the private fields; null when it is not theirs. */
  async findOwnedFull(listingId: string, userId: string) {
    const [row] = await this.database
      .select({
        ...SELECT_PUBLIC,
        unitNoPrivate: listings.unitNoPrivate,
        exactAddressPrivate: listings.exactAddressPrivate,
        noBrokerResponses: listings.noBrokerResponses,
        isExclusive: listings.isExclusive,
        shownBy: listings.shownBy,
        secondaryPhone: listings.secondaryPhone,
      })
      .from(listings)
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .limit(1);
    return row ?? null;
  }

  async findPublishedByCode(listingCode: string) {
    const [row] = await this.database
      .select(SELECT_PUBLIC)
      .from(listings)
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(
        and(
          eq(listings.listingCode, listingCode),
          // A sold listing keeps its page. It left search the moment it was
          // marked, but the URL has been shared and indexed, and a 404 there
          // tells a reader nothing about what happened.
          inArray(listings.status, ['published', 'unavailable']),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * One read of a published listing by someone other than its owner. A single
   * atomic increment; matches nothing for any other status, or for the owner.
   * shortcut: every read counts, no per-visitor dedupe; add one if the number is sold as reach.
   */
  async recordView(listingCode: string, viewerId: string | null): Promise<void> {
    await this.database
      .update(listings)
      .set({ viewCount: sql`${listings.viewCount} + 1` })
      .where(
        and(
          eq(listings.listingCode, listingCode),
          eq(listings.status, 'published'),
          viewerId === null ? undefined : ne(listings.postedByUserId, viewerId),
        ),
      );
  }

  /**
   * The few public facts about a paused or expired listing, for the "no longer
   * available" page. Sold and rented keep their full page (findPublishedByCode)
   * and every other status is a plain miss.
   */
  async findUnavailableStub(listingCode: string) {
    const [row] = await this.database
      .select(SELECT_STUB)
      .from(listings)
      .where(and(eq(listings.listingCode, listingCode), inArray(listings.status, [...STUB_STATUSES])))
      .limit(1);
    return row ?? null;
  }

  /** A buyer's saved listings that are paused or expired, as stubs, newest save first. */
  async listShortlistStubs(userId: string) {
    return this.database
      .select(SELECT_STUB)
      .from(shortlistedListings)
      .innerJoin(listings, eq(listings.id, shortlistedListings.listingId))
      .where(and(eq(shortlistedListings.userId, userId), inArray(listings.status, [...STUB_STATUSES])))
      .orderBy(desc(shortlistedListings.createdAt))
      .limit(MAX_SHORTLIST);
  }

  /**
   * Live listings like the one with this code: same city and purpose, ranked
   * by same locality, same type, same bedrooms, then nearest price. Null when
   * no visible listing has the code.
   */
  async findSimilarTo(listingCode: string) {
    const price = sql`coalesce(${listings.salePricePaise}, ${listings.monthlyRentPaise})`;
    const [subject] = await this.database
      .select({
        id: listings.id,
        city: listings.city,
        state: listings.state,
        purpose: listings.purpose,
        propertyType: listings.propertyType,
        localityPublic: listings.localityPublic,
        bedrooms: listings.bedrooms,
        price: sql<string | null>`${price}`,
      })
      .from(listings)
      .where(
        and(
          eq(listings.listingCode, listingCode),
          // Paused and expired too, so their "no longer available" page can still suggest others.
          inArray(listings.status, [...SHORTLIST_VISIBLE_STATUSES, ...STUB_STATUSES]),
        ),
      )
      .limit(1);
    if (!subject) return null;

    return this.database
      .select(SELECT_PUBLIC)
      .from(listings)
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(
        and(
          eq(listings.status, 'published'),
          // Older listings are stored as "Bengaluru Urban", newer ones as "Bengaluru".
          inArray(sql`lower(${listings.city})`, citySpellings(subject.city, subject.state)),
          eq(listings.purpose, subject.purpose),
          sql`${listings.id} <> ${subject.id}`,
        ),
      )
      .orderBy(
        // Booleans sort false before true, so each preference is descending.
        sql`(lower(${listings.localityPublic}) = lower(${subject.localityPublic})) desc`,
        sql`(${listings.propertyType} = ${subject.propertyType}) desc`,
        sql`(${listings.bedrooms} = ${subject.bedrooms}) desc nulls last`,
        sql`abs(${price} - ${subject.price}::bigint) asc nulls last`,
        desc(listings.publishedAt),
      )
      .limit(MAX_SIMILAR);
  }

  /**
   * Saves a listing for a buyer. False when there is no listing they could
   * see under that code; saving one already saved is a no-op, not an error.
   */
  async addToShortlist(userId: string, listingCode: string): Promise<boolean> {
    const [listing] = await this.database
      .select({ id: listings.id })
      .from(listings)
      .where(
        and(
          eq(listings.listingCode, listingCode),
          inArray(listings.status, [...SHORTLIST_VISIBLE_STATUSES]),
        ),
      )
      .limit(1);
    if (!listing) return false;

    await this.database
      .insert(shortlistedListings)
      .values({ userId, listingId: listing.id })
      .onConflictDoNothing();
    return true;
  }

  async removeFromShortlist(userId: string, listingCode: string): Promise<void> {
    await this.database
      .delete(shortlistedListings)
      .where(
        and(
          eq(shortlistedListings.userId, userId),
          inArray(
            shortlistedListings.listingId,
            this.database.select({ id: listings.id }).from(listings).where(eq(listings.listingCode, listingCode)),
          ),
        ),
      );
  }

  /** A buyer's saved listings, newest save first, in the public shape. */
  async listShortlist(userId: string) {
    return this.database
      .select(SELECT_PUBLIC)
      .from(shortlistedListings)
      .innerJoin(listings, eq(listings.id, shortlistedListings.listingId))
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(
        and(
          eq(shortlistedListings.userId, userId),
          // A listing taken down after it was saved drops out quietly.
          inArray(listings.status, [...SHORTLIST_VISIBLE_STATUSES]),
        ),
      )
      .orderBy(desc(shortlistedListings.createdAt))
      .limit(MAX_SHORTLIST);
  }

  /**
   * What a contact reveal needs: the title and who posted it.
   *
   * Published only — narrower than findPublishedByCode. A sold listing keeps
   * its page, but its owner has not agreed to be called about it any more.
   */
  async findContactSubject(listingCode: string) {
    const [row] = await this.database
      .select({
        code: listings.listingCode,
        name: listings.title,
        ownerUserId: listings.postedByUserId,
        // The poster as this listing's page names them, for the Blocked people list.
        posterName: sql<string | null>`(${SELLER_NAME})`,
        secondaryPhone: listings.secondaryPhone,
        shareWithAgents: listings.shareWithAgents,
      })
      .from(listings)
      .where(and(eq(listings.listingCode, listingCode), eq(listings.status, 'published')))
      .limit(1);

    return row ?? null;
  }

  /** The poster's own account number, read via the users FK as SELLER_NAME does; to refuse it as a second number. */
  async findPosterPhone(userId: string): Promise<string | null> {
    const result = await this.database.execute<{ phone: string | null }>(
      sql`select phone from identity.users where id = ${userId}`,
    );
    return result.rows[0]?.phone ?? null;
  }

  /** Every listing code this user has posted, whatever its status. Unpaged on purpose. */
  async listCodesPostedBy(userId: string): Promise<string[]> {
    const rows = await this.database
      .select({ code: listings.listingCode })
      .from(listings)
      .where(eq(listings.postedByUserId, userId));

    return rows.map((row) => row.code);
  }

  /**
   * The codes of these people's listings that anyone may still see, live ones
   * first: a sold or paused home stays in Saved. One query however many people.
   */
  async listLiveCodesOf(userIds: string[], limit: number): Promise<string[]> {
    if (userIds.length === 0) return [];
    const rows = await this.database
      .select({ code: listings.listingCode })
      .from(listings)
      .where(and(inArray(listings.postedByUserId, userIds), inArray(listings.status, [...SHORTLIST_VISIBLE_STATUSES, ...STUB_STATUSES])))
      .orderBy(sql`${listings.status} <> 'published'`, desc(listings.publishedAt), asc(listings.id))
      .limit(limit);

    return rows.map((row) => row.code);
  }

  // ── Photos ──────────────────────────────────────────────────────────────

  /**
   * What the public sees: live photos, cover first, then in the order they
   * were added — or live floor plans, in order. Removed media never appears.
   */
  async listPhotos(listingId: string, kind: ImageKind = 'photo') {
    return this.database
      .select(SELECT_IMAGE)
      .from(listingMedia)
      .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, kind), isNull(listingMedia.removedAt)))
      .orderBy(desc(listingMedia.isCover), asc(listingMedia.sortOrder), asc(listingMedia.createdAt));
  }

  /** The poster's view: photos then floor plans, removed ones included with the reason. */
  async listOwnPhotos(listingId: string) {
    return this.database
      .select({ ...SELECT_IMAGE, removedReason: listingMedia.removedReason })
      .from(listingMedia)
      .where(and(eq(listingMedia.listingId, listingId), inArray(listingMedia.kind, IMAGE_KINDS)))
      .orderBy(
        desc(eq(listingMedia.kind, 'photo')),
        desc(listingMedia.isCover),
        asc(listingMedia.sortOrder),
        asc(listingMedia.createdAt),
      );
  }

  /** One photo or floor plan on this listing, live or removed; null when there is none. */
  async findPhoto(listingId: string, photoId: string) {
    const [row] = await this.database
      .select({ kind: SELECT_IMAGE.kind, removedAt: listingMedia.removedAt })
      .from(listingMedia)
      .where(onListing(listingId, photoId))
      .limit(1);
    return row ?? null;
  }

  /** False when there is no live photo (not a floor plan) with this id on this listing. */
  async setPhotoTag(listingId: string, photoId: string, tag: PhotoTag | null): Promise<boolean> {
    const updated = await this.database
      .update(listingMedia)
      .set({ tag })
      .where(and(onListing(listingId, photoId), eq(listingMedia.kind, 'photo'), isNull(listingMedia.removedAt)))
      .returning({ id: listingMedia.id });
    return updated.length > 0;
  }

  /** Who may change a listing's photos, and whether it can still be changed. */
  async findListingOwner(listingId: string) {
    const [row] = await this.database
      .select({ postedByUserId: listings.postedByUserId, status: listings.status, listingCode: listings.listingCode })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    return row ?? null;
  }

  /**
   * Adds a photo or floor plan unless the listing already has `maxPhotos` of
   * that kind. Removed ones do not count: the owner did not choose to keep them.
   *
   * The listing row is locked for the length of the insert, so two uploads
   * arriving together cannot both see 29 photos and make 31, and cannot both
   * decide they are the first and fight over the one-cover index. Only a
   * photo is ever the cover.
   *
   * A new photo puts a reviewed listing back in the moderation queue, as an
   * edit does: the reviewer approved the photos they saw, not this one.
   *
   * `postedByUserId` is the listing's poster, whose media quota it counts against.
   */
  async addPhoto(
    input: {
      contentType: string;
      id: string;
      kind: ImageKind;
      listingId: string;
      sizeBytes: number;
      storageKey: string;
      tag: PhotoTag | null;
      url: string;
    },
    maxPhotos: number,
    postedByUserId: string,
  ): Promise<{ added: true; isCover: boolean } | { added: false; reason: 'full' | 'quota' }> {
    return this.database.transaction(async (tx) => {
      // The quota lock before the row lock, on every path, so they never deadlock.
      if (!(await hasRoomForMedia(tx, postedByUserId, input.sizeBytes))) return { added: false, reason: 'quota' };
      await lockListing(tx, input.listingId);

      const existing = await tx
        .select({
          isCover: listingMedia.isCover,
          sortOrder: listingMedia.sortOrder,
          removedAt: listingMedia.removedAt,
        })
        .from(listingMedia)
        .where(and(eq(listingMedia.listingId, input.listingId), eq(listingMedia.kind, input.kind)));

      if (existing.filter((item) => item.removedAt === null).length >= maxPhotos) return { added: false, reason: 'full' };

      const isCover = input.kind === 'photo' && !existing.some((photo) => photo.isCover);
      const sortOrder = existing.reduce((highest, photo) => Math.max(highest, photo.sortOrder), -1) + 1;

      await tx.insert(listingMedia).values({ ...input, isCover, sortOrder });
      await tx.update(listings).set({ reviewedAt: null, status: backToReviewIf(sql`true`) }).where(eq(listings.id, input.listingId));

      return { added: true, isCover };
    });
  }

  /** False when there is no live photo (not a floor plan) with this id on this listing. */
  async setCoverPhoto(listingId: string, photoId: string): Promise<boolean> {
    return this.database.transaction(async (tx) => {
      // Locked as addPhoto and removePhotoByAdmin do, so an admin removal cannot interleave.
      await lockListing(tx, listingId);
      const [photo] = await tx
        .select({ id: listingMedia.id })
        .from(listingMedia)
        .where(and(onListing(listingId, photoId), eq(listingMedia.kind, 'photo'), isNull(listingMedia.removedAt)));
      if (!photo) return false;

      // Unset first: the partial unique index allows one cover at a time,
      // even for the instant between the two updates.
      await tx
        .update(listingMedia)
        .set({ isCover: false })
        .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.isCover, true)));
      await tx
        .update(listingMedia)
        .set({ isCover: true })
        .where(and(eq(listingMedia.id, photoId), isNull(listingMedia.removedAt)));
      return true;
    });
  }

  /**
   * Deletes the row — a photo or floor plan, live or removed by an admin —
   * and hands back where its bytes are, for the caller to delete. If the
   * cover went, the next photo in order becomes the cover — a listing with
   * photos never shows none.
   */
  async removePhoto(listingId: string, photoId: string) {
    return this.database.transaction(async (tx) => {
      await lockListing(tx, listingId);
      const [removed] = await tx
        .delete(listingMedia)
        .where(onListing(listingId, photoId))
        .returning({ storageKey: listingMedia.storageKey, isCover: listingMedia.isCover, removedAt: listingMedia.removedAt });
      if (!removed) return null;
      // Only an agent's or builder's: removing shows nothing new on an owner's, so its review stands.
      // One an admin already took off changes nothing the public sees.
      if (removed.removedAt === null) {
        await tx
          .update(listings)
          .set({ reviewedAt: null, status: backToReviewIf(sql`true`) })
          .where(and(eq(listings.id, listingId), ne(listings.relationship, 'owner')));
      }

      if (removed.isCover) await handCoverOn(tx, listingId);

      return { storageKey: removed.storageKey };
    });
  }

  /**
   * An admin takes one photo, floor plan, finished video or voice-over off the
   * public listing. The row stays, so its poster sees what went and why; it
   * stops being the cover and the oldest live photo takes over. `send` runs in
   * the same transaction, so the poster's notice is written only if the
   * removal is.
   *
   * 'missing' when there is no such media on the listing (a half-uploaded
   * video included); 'already' when it was removed before.
   */
  async removePhotoByAdmin(
    listingId: string,
    photoId: string,
    adminUserId: string,
    reason: string,
    send?: (
      tx: Executor,
      listing: { postedByUserId: string; listingCode: string; title: string; kind: MediaKind },
    ) => Promise<void>,
  ): Promise<{ listingCode: string; kind: MediaKind } | 'missing' | 'already'> {
    return this.database.transaction(async (tx) => {
      // Locked first, as addPhoto does, so the cover handover cannot race an upload.
      await lockListing(tx, listingId);
      const [listing] = await tx
        .select({ postedByUserId: listings.postedByUserId, listingCode: listings.listingCode, title: listings.title })
        .from(listings)
        .where(eq(listings.id, listingId));
      if (!listing) return 'missing';

      // Not onListing: that is the poster's photo routes, which must never touch a video.
      const [photo] = await tx
        .select({ kind: sql<MediaKind>`${listingMedia.kind}`, isCover: listingMedia.isCover, removedAt: listingMedia.removedAt })
        .from(listingMedia)
        .where(
          and(
            eq(listingMedia.id, photoId),
            eq(listingMedia.listingId, listingId),
            inArray(listingMedia.kind, MEDIA_KINDS),
            sql`${listingMedia.url} <> ''`,
          ),
        );
      if (!photo) return 'missing';
      if (photo.removedAt !== null) return 'already';

      await tx
        .update(listingMedia)
        .set({ removedAt: new Date(), removedReason: reason, removedBy: adminUserId, isCover: false })
        .where(eq(listingMedia.id, photoId));
      if (photo.isCover) await handCoverOn(tx, listingId);

      await send?.(tx as unknown as Executor, { ...listing, kind: photo.kind });
      return { listingCode: listing.listingCode, kind: photo.kind };
    });
  }

  /** Everything needed to decide whether to serve a photo, and what to serve. */
  /**
   * A video row is pending while its url is '' and finished once it has one.
   * Starting an upload clears the listing's earlier pending ones; the keys
   * returned are files the caller should delete.
   *
   * The declared size is held against the poster's media quota from the
   * start, since the pieces can never run past it. `id` is null when it does
   * not fit; the stale uploads are cleared either way.
   */
  async startVideo(
    listingId: string,
    file: { storageKey: string; contentType: string; sizeBytes: number },
    kind: StreamedMediaKind,
    postedByUserId: string,
  ): Promise<{ id: string | null; staleKeys: string[] }> {
    return this.database.transaction(async (tx) => {
      await lockMediaQuota(tx, postedByUserId);
      const stale = await tx
        .delete(listingMedia)
        .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, kind), eq(listingMedia.url, '')))
        .returning({ storageKey: listingMedia.storageKey });
      const staleKeys = stale.map((item) => item.storageKey).filter((key): key is string => key !== null);
      // finishVideo drops the live one, so it does not count against its replacement.
      const [live] = await tx
        .select({ bytes: sql<string>`coalesce(sum(${listingMedia.sizeBytes}), 0)::float8` })
        .from(listingMedia)
        .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, kind), isNull(listingMedia.removedAt)));
      if (!(await hasRoomForMedia(tx, postedByUserId, file.sizeBytes - Number(live?.bytes ?? 0)))) {
        return { id: null, staleKeys };
      }
      const [row] = await tx
        .insert(listingMedia)
        .values({ listingId, kind, url: '', ...file })
        .returning({ id: listingMedia.id });
      return { id: row.id, staleKeys };
    });
  }

  async findVideoUpload(uploadId: string, kind: StreamedMediaKind = 'video') {
    const [row] = await this.database
      .select({
        listingId: listingMedia.listingId,
        storageKey: listingMedia.storageKey,
        contentType: listingMedia.contentType,
        sizeBytes: listingMedia.sizeBytes,
      })
      .from(listingMedia)
      .where(and(eq(listingMedia.id, uploadId), eq(listingMedia.kind, kind), eq(listingMedia.url, '')))
      .limit(1);
    return row ?? null;
  }

  /**
   * Marks the upload finished and drops the listing's earlier video; returns
   * the files to delete: that video's, and the pieces the upload arrived in.
   * They are queued with the rows, so none is left if the delete never
   * happens. The finished video is new to buyers, so a reviewed
   * listing goes back in the moderation queue, as it does for a new photo.
   *
   * Null, with nothing changed, when the pending upload is gone (swept as
   * abandoned, or replaced by a newer start): the live video must not be
   * dropped for an upload that no longer exists.
   */
  async finishVideo(
    uploadId: string,
    listingId: string,
    storageKey: string,
    url: string,
    kind: StreamedMediaKind = 'video',
  ): Promise<string[] | null> {
    return this.database.transaction(async (tx) => {
      await lockListing(tx, listingId);
      const pending = and(
        eq(listingMedia.id, uploadId),
        eq(listingMedia.listingId, listingId),
        eq(listingMedia.kind, kind),
        eq(listingMedia.url, ''),
      );
      const pieces = await tx.select({ storageKey: listingMedia.storageKey }).from(listingMedia).where(pending);
      const finished = await tx
        .update(listingMedia)
        .set({ storageKey, url })
        .where(pending)
        .returning({ id: listingMedia.id });
      if (finished.length === 0) return null;
      const old = await tx
        .delete(listingMedia)
        .where(
          and(
            eq(listingMedia.listingId, listingId),
            eq(listingMedia.kind, kind),
            ne(listingMedia.id, uploadId),
            sql`${listingMedia.url} <> ''`,
          ),
        )
        .returning({ storageKey: listingMedia.storageKey });
      await tx.update(listings).set({ reviewedAt: null, status: backToReviewIf(sql`true`) }).where(eq(listings.id, listingId));
      const keys = [...pieces, ...old]
        .map((item) => item.storageKey)
        .filter((key): key is string => key !== null && key !== storageKey);
      await queueFileDeletion(tx, keys);
      return keys;
    });
  }

  /** Pending uploads (url '') started before `before`, oldest first: abandoned, for the sweeper. */
  async findAbandonedUploads(before: Date, limit: number) {
    return this.database
      .select({ id: listingMedia.id, storageKey: listingMedia.storageKey })
      .from(listingMedia)
      .where(and(eq(listingMedia.url, ''), lt(listingMedia.createdAt, before)))
      .orderBy(asc(listingMedia.createdAt))
      .limit(limit);
  }

  /** Deletes these uploads if they are still pending; one finished meanwhile is left alone. */
  async deleteAbandonedUploads(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const deleted = await this.database
      .delete(listingMedia)
      .where(and(inArray(listingMedia.id, ids), eq(listingMedia.url, '')))
      .returning({ id: listingMedia.id });
    return deleted.length;
  }

  /** Drops an upload that will never be finished. A finished one is left alone. */
  async discardVideoUpload(uploadId: string) {
    await this.database.delete(listingMedia).where(and(eq(listingMedia.id, uploadId), eq(listingMedia.url, '')));
  }

  /** The listing's finished video, if any. */
  async findVideo(listingId: string, kind: StreamedMediaKind = 'video') {
    const [row] = await this.database
      .select({ id: listingMedia.id, url: listingMedia.url, contentType: listingMedia.contentType })
      .from(listingMedia)
      // A video or voice-over a moderator removed is never served as the listing's own.
      .where(
        and(
          eq(listingMedia.listingId, listingId),
          eq(listingMedia.kind, kind),
          sql`${listingMedia.url} <> ''`,
          isNull(listingMedia.removedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * Photos, finished videos and voice-overs for a page of listings in one query, so the
   * review queue never asks once per listing. Same order as `listPhotos`.
   */
  async listMediaFor(listingIds: string[]) {
    if (listingIds.length === 0) return [];
    return this.database
      .select({
        listingId: listingMedia.listingId,
        id: listingMedia.id,
        kind: listingMedia.kind,
        url: listingMedia.url,
        isCover: listingMedia.isCover,
        tag: listingMedia.tag,
        contentType: listingMedia.contentType,
      })
      .from(listingMedia)
      .where(
        and(
          inArray(listingMedia.listingId, listingIds),
          inArray(listingMedia.kind, ['photo', 'floor_plan', 'video', 'voice_over']),
          sql`${listingMedia.url} <> ''`,
          isNull(listingMedia.removedAt),
        ),
      )
      .orderBy(desc(listingMedia.isCover), asc(listingMedia.sortOrder), asc(listingMedia.createdAt));
  }

  async removeVideos(listingId: string, kind: StreamedMediaKind = 'video') {
    const removed = await this.database
      .delete(listingMedia)
      .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, kind)))
      .returning({ storageKey: listingMedia.storageKey });
    if (removed.length > 0) {
      await this.database
        .update(listings)
        .set({ reviewedAt: null, status: backToReviewIf(sql`true`) })
        .where(and(eq(listings.id, listingId), ne(listings.relationship, 'owner')));
    }
    return removed.map((item) => item.storageKey).filter((key): key is string => key !== null);
  }

  /** Like findPhotoFile, for a finished video. */
  async findVideoFile(videoId: string, kind: StreamedMediaKind = 'video') {
    const [row] = await this.database
      .select({
        storageKey: listingMedia.storageKey,
        removedAt: listingMedia.removedAt,
        listingStatus: listings.status,
        postedByUserId: listings.postedByUserId,
      })
      .from(listingMedia)
      .innerJoin(listings, eq(listings.id, listingMedia.listingId))
      .where(and(eq(listingMedia.id, videoId), eq(listingMedia.kind, kind), sql`${listingMedia.url} <> ''`))
      .limit(1);
    return row ?? null;
  }

  async findPhotoFile(photoId: string) {
    const [row] = await this.database
      .select({
        storageKey: listingMedia.storageKey,
        removedAt: listingMedia.removedAt,
        listingStatus: listings.status,
        postedByUserId: listings.postedByUserId,
      })
      .from(listingMedia)
      .innerJoin(listings, eq(listings.id, listingMedia.listingId))
      .where(and(eq(listingMedia.id, photoId), inArray(listingMedia.kind, IMAGE_KINDS)))
      .limit(1);

    return row ?? null;
  }

  /**
   * One of the caller's own listings, with the fields an edit is checked
   * against.
   *
   * An edit arrives as a patch, so "is the carpet area smaller than the
   * built-up area" can only be answered against the merged result — which
   * means reading what is stored before writing over it.
   */
  /**
   * Deletes the poster's own listing for good. Its photos, video, documents,
   * reports and shortlist entries go with it (each cascades); the files they
   * point at are returned for the caller to remove from storage. Null when the
   * listing is not this user's; 'kept' when our team took it down, because it
   * and its reports stay as the record.
   */
  async deleteOwned(listingId: string, userId: string) {
    return this.database.transaction(async (tx) => {
      await lockListing(tx, listingId);
      const [listing] = await tx
        .select({ listingCode: listings.listingCode, status: listings.status })
        .from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)));
      if (!listing) return null;
      if (listing.status === 'rejected') return 'kept' as const;
      if (listing.status === 'under_review') {
        // In this transaction, unlike the caller's optional audit record: the next post depends on it.
        await tx.execute(sql`
          insert into audit.entries (actor_user_id, action, subject_type, subject_id)
          values (${userId}, ${DELETED_WHILE_HIDDEN}, 'listing', ${listing.listingCode})
        `);
      }
      const [media, documents] = await Promise.all([
        tx.select({ key: listingMedia.storageKey }).from(listingMedia).where(eq(listingMedia.listingId, listingId)),
        tx.select({ key: listingDocuments.storageKey }).from(listingDocuments).where(eq(listingDocuments.listingId, listingId)),
      ]);
      await tx.delete(listings).where(eq(listings.id, listingId));
      const keys = [...media, ...documents].map((row) => row.key).filter((key): key is string => Boolean(key));
      await queueFileDeletion(tx, keys);
      return { listingCode: listing.listingCode, storageKeys: keys };
    });
  }

  async findOwned(listingId: string, userId: string) {
    const [row] = await this.database
      .select({
        id: listings.id,
        status: listings.status,
        purpose: listings.purpose,
        salePricePaise: listings.salePricePaise,
        monthlyRentPaise: listings.monthlyRentPaise,
        propertyType: listings.propertyType,
        builtUpAreaSqft: listings.builtUpAreaSqft,
        carpetAreaSqft: listings.carpetAreaSqft,
        superBuiltUpAreaSqft: listings.superBuiltUpAreaSqft,
        propertySubtype: listings.propertySubtype,
        locatedIn: listings.locatedIn,
        transactionType: listings.transactionType,
        rentMode: listings.rentMode,
        occupancy: listings.occupancy,
        relationship: listings.relationship,
        title: listings.title,
        description: listings.description,
        localityPublic: listings.localityPublic,
        city: listings.city,
        state: listings.state,
        // Every public text field, so publish can check them all.
        subLocality: listings.subLocality,
        landmark: listings.landmark,
        towerName: listings.towerName,
        projectName: listings.projectName,
        directions: listings.directions,
        pgName: listings.pgName,
        idealFor: listings.idealFor,
        currentBusiness: listings.currentBusiness,
        expectedRentalPaise: listings.expectedRentalPaise,
        priceIncludes: listings.priceIncludes,
        isDepositNegotiable: listings.isDepositNegotiable,
        utilitiesIncluded: listings.utilitiesIncluded,
        parkingCharges: listings.parkingCharges,
        paintingCharges: listings.paintingCharges,
        rentOffers: listings.rentOffers,
        brokerageBp: listings.brokerageBp,
        noBrokerResponses: listings.noBrokerResponses,
        isAllInclusivePrice: listings.isAllInclusivePrice,
        isTaxExcluded: listings.isTaxExcluded,
        bookingAmountPaise: listings.bookingAmountPaise,
        annualDuesPaise: listings.annualDuesPaise,
        propertyFloor: listings.propertyFloor,
        totalFloors: listings.totalFloors,
        pgFor: listings.pgFor,
        pgRoomOptions: listings.pgRoomOptions,
        possessionStatus: listings.possessionStatus,
        reraNumber: listings.reraNumber,
        isExclusive: listings.isExclusive,
        shareWithAgents: listings.shareWithAgents,
      })
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .limit(1);

    return row ?? null;
  }

  /**
   * The poster's own correction.
   *
   * `reviewedAt` is cleared, which puts an already-reviewed listing back in the
   * moderation queue: a reviewer approved the words they read, not the
   * listing's name, so a listing edited afterwards has not been reviewed (new
   * photos and video do the same, in addPhoto and finishVideo). The
   * referral award is paid at most once per listing, so this cannot pay twice.
   */
  /**
   * `clear` names details to blank, such as the old kind's after the type changes.
   * `reviewAsAgent` sends even an owner listing back for review on a material change.
   */
  async updateOwned(
    listingId: string,
    userId: string,
    patch: ListingEdit,
    clear: ReadonlyArray<keyof ListingDetails> = [],
    reviewAsAgent = false,
  ) {
    const paise = (value: number | undefined) =>
      value === undefined ? undefined : BigInt(value);
    // Where and what the property is: what an ownership document was checked against.
    const identity: Array<readonly [AnyPgColumn, unknown]> = [
      [listings.city, patch.city],
      [listings.state, patch.state],
      [listings.localityPublic, patch.localityPublic],
      [listings.subLocality, patch.subLocality],
      [listings.pincode, patch.pincode],
      [listings.latitude, patch.latitude],
      [listings.longitude, patch.longitude],
      [listings.exactAddressPrivate, patch.exactAddressPrivate],
      [listings.unitNoPrivate, patch.unitNoPrivate],
      [listings.towerName, patch.towerName],
      [listings.projectName, patch.projectName],
      [listings.propertyType, patch.propertyType],
      [listings.carpetAreaSqft, patch.carpetAreaSqft],
      [listings.builtUpAreaSqft, patch.builtUpAreaSqft],
      [listings.superBuiltUpAreaSqft, patch.superBuiltUpAreaSqft],
      [listings.plotAreaSqft, patch.plotAreaSqft],
      [listings.areaUnit, patch.areaUnit],
    ];
    // What a buyer decides on: an approved agent's listing that changes any of it is checked again.
    const material = changesAny([
      ...identity,
      [listings.title, patch.title],
      [listings.description, patch.description],
      [listings.videoUrl, patch.videoUrl],
      [listings.propertySubtype, patch.propertySubtype],
      [listings.bedrooms, patch.bedrooms],
      [listings.salePricePaise, paise(patch.salePricePaise)],
      [listings.monthlyRentPaise, paise(patch.monthlyRentPaise)],
      [listings.maintenancePaise, paise(patch.maintenancePaise)],
      [listings.securityDepositPaise, paise(patch.securityDepositPaise)],
      [listings.expectedRentalPaise, patch.expectedRentalPaise],
      [listings.bookingAmountPaise, patch.bookingAmountPaise],
      [listings.annualDuesPaise, patch.annualDuesPaise],
      [listings.membershipChargePaise, patch.membershipChargePaise],
      [listings.moveInChargePaise, patch.moveInChargePaise],
      [listings.electricityChargePaise, patch.electricityChargePaise],
      [listings.foodChargePaise, patch.foodChargePaise],
      [listings.currentLeaseRentPaise, patch.currentLeaseRentPaise],
      [listings.priceDisplay, patch.priceDisplay],
      [listings.pgName, patch.pgName],
      // A JS array would bind as a Postgres array, so the rooms are compared as jsonb text.
      [listings.pgRoomOptions, patch.pgRoomOptions === undefined ? undefined : sql`${JSON.stringify(patch.pgRoomOptions)}::jsonb`],
      [listings.directions, patch.directions],
      [listings.landmark, patch.landmark],
    ]);

    const [row] = await this.database
      .update(listings)
      .set({
        status: backToReviewIf(material, reviewAsAgent),
        isVerified: sql`${listings.isVerified} and not ${changesAny(identity)}`,
        title: patch.title,
        description: patch.description,
        videoUrl: patch.videoUrl,
        propertyType: patch.propertyType,
        localityPublic: patch.localityPublic,
        city: patch.city,
        state: patch.state,
        pincode: patch.pincode,
        latitude: patch.latitude,
        longitude: patch.longitude,
        salePricePaise: paise(patch.salePricePaise),
        monthlyRentPaise: paise(patch.monthlyRentPaise),
        maintenancePaise: paise(patch.maintenancePaise),
        securityDepositPaise: paise(patch.securityDepositPaise),
        bedrooms: patch.bedrooms,
        bathrooms: patch.bathrooms,
        balconies: patch.balconies,
        builtUpAreaSqft: patch.builtUpAreaSqft,
        carpetAreaSqft: patch.carpetAreaSqft,
        superBuiltUpAreaSqft: patch.superBuiltUpAreaSqft,
        propertySubtype: patch.propertySubtype,
        locatedIn: patch.locatedIn,
        transactionType: patch.transactionType,
        rentMode: patch.rentMode,
        occupancy: patch.occupancy,
        areaUnit: patch.areaUnit,
        subLocality: patch.subLocality,
        landmark: patch.landmark,
        towerName: patch.towerName,
        projectName: patch.projectName,
        directions: patch.directions,
        unitNoPrivate: patch.unitNoPrivate,
        exactAddressPrivate: patch.exactAddressPrivate,
        bedroomSizes: patch.bedroomSizes,
        flooring: patch.flooring,
        otherRooms: patch.otherRooms,
        overlooking: patch.overlooking,
        priceIncludes: patch.priceIncludes,
        utilitiesIncluded: patch.utilitiesIncluded,
        rentOffers: patch.rentOffers,
        kitchenType: patch.kitchenType,
        currentCondition: patch.currentCondition,
        priceDisplay: patch.priceDisplay,
        maintenancePeriod: patch.maintenancePeriod,
        parkingCharges: patch.parkingCharges,
        paintingCharges: patch.paintingCharges,
        coveredParking: patch.coveredParking,
        openParking: patch.openParking,
        brokerageBp: patch.brokerageBp,
        membershipChargePaise: patch.membershipChargePaise,
        expectedRentalPaise: patch.expectedRentalPaise,
        isUnderLoan: patch.isUnderLoan,
        hasSimilarUnits: patch.hasSimilarUnits,
        isDepositNegotiable: patch.isDepositNegotiable,
        noBrokerResponses: patch.noBrokerResponses,
        zoneType: patch.zoneType,
        locationHub: patch.locationHub,
        buildingType: patch.buildingType,
        pantry: patch.pantry,
        electricityConnection: patch.electricityConnection,
        sewage: patch.sewage,
        foodCharges: patch.foodCharges,
        pgManagedBy: patch.pgManagedBy,
        flatmateRoomType: patch.flatmateRoomType,
        locatedNear: patch.locatedNear,
        constructionTypes: patch.constructionTypes,
        weekendMeals: patch.weekendMeals,
        pgRentIncludes: patch.pgRentIncludes,
        commonAreas: patch.commonAreas,
        allowedInHouse: patch.allowedInHouse,
        pgServices: patch.pgServices,
        flatmateRoomFeatures: patch.flatmateRoomFeatures,
        idealFor: patch.idealFor,
        currentBusiness: patch.currentBusiness,
        seatsMin: patch.seatsMin,
        seatsMax: patch.seatsMax,
        cabins: patch.cabins,
        meetingRooms: patch.meetingRooms,
        passengerLifts: patch.passengerLifts,
        serviceLifts: patch.serviceLifts,
        staircases: patch.staircases,
        privateWashrooms: patch.privateWashrooms,
        sharedWashrooms: patch.sharedWashrooms,
        entranceWidthFt: patch.entranceWidthFt,
        ceilingHeightFt: patch.ceilingHeightFt,
        floorsAllowed: patch.floorsAllowed,
        openSides: patch.openSides,
        roadWidthFt: patch.roadWidthFt,
        leaseDurationYears: patch.leaseDurationYears,
        leaseYearsRemaining: patch.leaseYearsRemaining,
        pgTotalBeds: patch.pgTotalBeds,
        pgNoticeDays: patch.pgNoticeDays,
        pgLockInDays: patch.pgLockInDays,
        plotLengthFt: patch.plotLengthFt,
        plotBreadthFt: patch.plotBreadthFt,
        expectedRoiBp: patch.expectedRoiBp,
        rentEscalationBp: patch.rentEscalationBp,
        currentLeaseRentPaise: patch.currentLeaseRentPaise,
        foodChargePaise: patch.foodChargePaise,
        moveInChargePaise: patch.moveInChargePaise,
        electricityChargePaise: patch.electricityChargePaise,
        willModifyInteriors: patch.willModifyInteriors,
        isCornerProperty: patch.isCornerProperty,
        isMainRoadFacing: patch.isMainRoadFacing,
        hasFireNoc: patch.hasFireNoc,
        hasOccupancyCertificate: patch.hasOccupancyCertificate,
        isPreLeased: patch.isPreLeased,
        isDgUpsIncluded: patch.isDgUpsIncluded,
        isManagerOnSite: patch.isManagerOnSite,
        isAllInclusivePrice: patch.isAllInclusivePrice,
        isTaxExcluded: patch.isTaxExcluded,
        bookingAmountPaise: patch.bookingAmountPaise,
        annualDuesPaise: patch.annualDuesPaise,
        plotAreaSqft: patch.plotAreaSqft,
        furnishing: patch.furnishing,
        propertyAgeYears: patch.propertyAgeYears,
        totalFloors: patch.totalFloors,
        propertyFloor: patch.propertyFloor,
        facing: patch.facing,
        ownershipType: patch.ownershipType,
        parking: patch.parking,
        amenities: patch.amenities,
        furnishingItems: patch.furnishingItems,
        isPriceNegotiable: patch.isPriceNegotiable,
        availableFrom: patch.availableFrom,
        preferredTenants: patch.preferredTenants,
        nonVegAllowed: patch.nonVegAllowed,
        petsAllowed: patch.petsAllowed,
        isMaintenanceIncluded: patch.isMaintenanceIncluded,
        waterSupply: patch.waterSupply,
        hasGatedSecurity: patch.hasGatedSecurity,
        lockInMonths: patch.lockInMonths,
        noticeMonths: patch.noticeMonths,
        possessionStatus: patch.possessionStatus,
        reraNumber: patch.reraNumber,
        isExclusive: patch.isExclusive,
        shareWithAgents: patch.shareWithAgents,
        visitAvailability: patch.visitAvailability,
        shownBy: patch.shownBy,
        secondaryPhone: patch.secondaryPhone,
        legalDocs: patch.legalDocs,
        reraApproved: patch.reraApproved,
        pgFor: patch.pgFor,
        pgSuitableFor: patch.pgSuitableFor,
        meals: patch.meals,
        gateClosesAt: patch.gateClosesAt,
        guestsAllowed: patch.guestsAllowed,
        pgName: patch.pgName,
        pgRoomOptions: patch.pgRoomOptions,
        reviewedAt: null,
        updatedAt: new Date(),
        ...Object.fromEntries(clear.map((key) => [key, sql`default`])),
      })
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .returning(SELECT_LISTING);

    return row ?? null;
  }

  /**
   * Sold or rented, and back again.
   *
   * One state for both words: which one a buyer reads comes from the listing's
   * purpose. `publishedAt` is left as it was — the listing was published then,
   * and a relist is not a new publication.
   */
  /**
   * Moves the poster's own listing from one status to another, only if it is
   * still in `from`: a listing our team hid meanwhile is not brought back by a
   * click made on a page loaded before. Null when it was not in `from`.
   */
  /** A draft becomes a listing: live at once, or waiting for an admin. Null if it is no longer a draft. */
  async publishDraft(listingId: string, userId: string, asked: 'published' | 'pending_review') {
    const { rows } = await this.database.execute<{ held: boolean }>(sql`select ${recentlyTakenDown(userId)} as held`);
    const to = asked === 'published' && rows[0]?.held ? 'pending_review' : asked;
    const [row] = await this.database
      .update(listings)
      .set({
        status: to,
        publishedAt: to === 'published' ? new Date() : null,
        updatedAt: new Date(),
        ...(to === 'published' ? freshPeriod() : {}),
      })
      .where(
        and(eq(listings.id, listingId), eq(listings.postedByUserId, userId), eq(listings.status, 'draft')),
      )
      .returning(SELECT_LISTING);

    return row ?? null;
  }

  /** The poster's own listing as their list shows it. Null when it is not theirs. */
  async findOwnedListing(listingId: string, userId: string) {
    const [row] = await this.database
      .select(SELECT_LISTING)
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .limit(1);
    return row ?? null;
  }

  /** `from` may list several states, for a move that is right from any of them. */
  async moveStatus(
    listingId: string,
    userId: string,
    from: ListingStatus | readonly ListingStatus[],
    to: ListingStatus,
  ) {
    const [row] = await this.database
      .update(listings)
      .set({
        // Resumed, put back or renewed after a change nobody has checked: an agent's or builder's waits for an admin.
        status:
          to === 'published'
            ? sql`case
                when ${listings.relationship} <> 'owner' and ${listings.status} <> 'published' and ${listings.reviewedAt} is null
                then 'pending_review'::estate.listing_status else 'published'::estate.listing_status end`
            : to,
        updatedAt: new Date(),
        ...(to === 'published' ? freshPeriod() : {}),
      })
      .where(
        and(
          eq(listings.id, listingId),
          eq(listings.postedByUserId, userId),
          typeof from === 'string' ? eq(listings.status, from) : inArray(listings.status, [...from]),
        ),
      )
      .returning(SELECT_LISTING);

    return row ?? null;
  }

  /**
   * Hands `send` the people who saved a listing and should hear about it, all
   * at once and in one transaction with whatever `send` writes. Never the owner
   * and never anyone in `blocked`. Each kind claims each saver with one
   * update, so a saver told of that kind in the last 24 hours is left out (an
   * owner toggling sold and back cannot spam them) and two edits racing cannot
   * tell them twice; if `send` fails the claim rolls back.
   *
   * Their accounts are locked before the claim, the order account deletion
   * takes them in; a saver who deleted theirs has no save left to claim.
   */
  async notifySavers(
    listingId: string,
    ownerId: string,
    blocked: readonly string[],
    kind: 'unavailable' | 'price_drop',
    send: (tx: Executor, userIds: string[]) => Promise<void>,
  ): Promise<number> {
    const eligible = and(
      eq(shortlistedListings.listingId, listingId),
      ne(shortlistedListings.userId, ownerId),
      blocked.length > 0 ? notInArray(shortlistedListings.userId, [...blocked]) : undefined,
    );
    return this.database.transaction(async (tx) => {
      const claimedAt =
        kind === 'price_drop' ? shortlistedListings.priceNotifiedAt : shortlistedListings.unavailableNotifiedAt;
      const due = and(eligible, or(isNull(claimedAt), lte(claimedAt, sql`now() - interval '24 hours'`)));
      const savers = await tx.select({ userId: shortlistedListings.userId }).from(shortlistedListings).where(due);
      if (savers.length === 0) return 0;
      const saverIds = savers.map((saver) => saver.userId);
      await lockActiveAccounts(tx, saverIds);

      const rows = await tx
        .update(shortlistedListings)
        .set(kind === 'price_drop' ? { priceNotifiedAt: sql`now()` } : { unavailableNotifiedAt: sql`now()` })
        .where(and(due, sql`${shortlistedListings.userId} = any(${sql.param(saverIds)}::uuid[])`))
        .returning({ userId: shortlistedListings.userId });
      if (rows.length > 0) await send(tx as unknown as Executor, rows.map((row) => row.userId));
      return rows.length;
    });
  }

  /**
   * Live listings due a reminder or expiry, in id order after `after`, so a
   * listing that fails is passed over rather than read again for ever.
   */
  async dueForExpiry(now: Date, limit: number, after: string | null) {
    return this.database
      .select({
        id: listings.id,
        listingCode: listings.listingCode,
        step: sql<ExpiryStep>`case when ${expirable(now)} then 'expire' else 'remind' end`,
      })
      .from(listings)
      .where(and(or(remindable(now), expirable(now)), after ? gt(listings.id, after) : undefined))
      .orderBy(asc(listings.id))
      .limit(limit);
  }

  /**
   * Reminds or expires one listing, and sends its notice in the same
   * transaction. The conditional update is the claim: with two API instances
   * running the job only one wins, and an owner who renews in between makes it
   * match nothing. False when it no longer applies.
   */
  async takeExpiryStep(
    id: string,
    step: ExpiryStep,
    now: Date,
    send?: (tx: Executor, listing: ExpiringListing) => Promise<void>,
  ): Promise<boolean> {
    return this.database.transaction(async (tx) => {
      await lockListingOwner(tx, eq(listings.id, id));
      const [listing] = await tx
        .update(listings)
        .set(step === 'remind' ? { expiryRemindedAt: now } : { status: 'expired', updatedAt: now })
        .where(and(eq(listings.id, id), step === 'remind' ? remindable(now) : expirable(now)))
        .returning({
          postedByUserId: listings.postedByUserId,
          listingCode: listings.listingCode,
          title: listings.title,
          confirmedAt: listings.confirmedAt,
        });
      if (!listing) return false;
      await send?.(tx as unknown as Executor, listing);
      return true;
    });
  }

  /** The owner's own listings, newest first; a tie on created_at falls back to id so pages never overlap. */
  async listForUser(userId: string, limit = 100, offset = 0) {
    return this.database
      .select({
        ...SELECT_LISTING,
        coverImageUrl: listingMedia.url,
        // What is filled in, for the owner's strength bar. Photos only: a
        // floor plan or video is not what buyers scroll past a listing for.
        photoCount: sql<number>`(select count(*)::int from ${listingMedia} where ${listingMedia.listingId} = ${listings.id} and ${listingMedia.kind} = 'photo' and ${listingMedia.removedAt} is null)`,
        descriptionLength: sql<number>`length(${listings.description})`,
        hasArea: sql<boolean>`(${listings.builtUpAreaSqft} is not null or ${listings.superBuiltUpAreaSqft} is not null or ${listings.carpetAreaSqft} is not null or ${listings.plotAreaSqft} is not null)`,
        hasBedrooms: sql<boolean>`${listings.bedrooms} is not null`,
        hasDeposit: sql<boolean>`${listings.securityDepositPaise} is not null`,
        hasAvailableFrom: sql<boolean>`${listings.availableFrom} is not null`,
        hasPossession: sql<boolean>`${listings.possessionStatus} is not null`,
        viewCount: listings.viewCount,
      })
      .from(listings)
      // The cover, so an owner can tell their listings apart at a glance.
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(eq(listings.postedByUserId, userId))
      .orderBy(desc(listings.createdAt), desc(listings.id))
      .limit(limit)
      .offset(offset);
  }

  async countForUser(userId: string): Promise<number> {
    const [row] = await this.database
      .select({ total: sql<number>`count(*)::int` })
      .from(listings)
      .where(eq(listings.postedByUserId, userId));
    return row?.total ?? 0;
  }

  /**
   * Listings an admin has not reviewed yet.
   *
   * An owner's listing is already live (post-moderation): the queue exists so
   * bad listings can be taken down and so the referral award has a checkpoint
   * that cannot be farmed by simply posting. An agent's or builder's listing
   * waits here in `pending_review`, unseen, until it is approved.
   */
  async listAwaitingReview(limit = 100) {
    return this.database
      .select({
        ...SELECT_LISTING,
        // Everything the public page reads, for the moderator's `details`.
        ...SELECT_PUBLIC,
        description: listings.description,
        videoUrl: listings.videoUrl,
        // Private to the poster; admins see them to review.
        isExclusive: listings.isExclusive,
        shownBy: listings.shownBy,
        secondaryPhone: listings.secondaryPhone,
        unitNoPrivate: listings.unitNoPrivate,
        exactAddressPrivate: listings.exactAddressPrivate,
      })
      .from(listings)
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(AWAITING_REVIEW)
      // Hidden ones first: nobody sees them until an admin acts, so they must
      // never wait behind a page of listings that are already live.
      .orderBy(desc(sql`${listings.status} = 'pending_review'`), asc(listings.createdAt))
      .limit(limit);
  }

  async findAwaitingReview(id: string) {
    const [row] = await this.database
      .select(SELECT_LISTING)
      .from(listings)
      .where(and(eq(listings.id, id), AWAITING_REVIEW))
      .limit(1);

    return row ?? null;
  }

  /**
   * Records the review outcome.
   *
   * Keeping a listing leaves it published and simply stamps it reviewed.
   * Rejecting takes a live listing down, which is the real difference from a
   * pre-publish gate: this removes something the public could already see.
   *
   * Applies only to a listing still in the review queue, the same condition
   * `findAwaitingReview` read. Between that read and this write, reports may
   * have hidden it, the owner may have paused it or marked it sold, or another
   * moderator may have decided; any of those wins, and this returns null.
   *
   * ponytail: an owner edit in between clears `reviewed_at` again, so the
   * decision still lands on text the moderator did not see. Compare
   * `updated_at` from the queue if that is ever observed.
   */
  async setModerationResult(
    id: string,
    status: 'published' | 'rejected',
    reviewedBy: string,
    reviewerFeedback: string | undefined,
    /** Runs in this transaction once the decision is recorded. */
    alsoInTransaction?: (
      tx: Executor,
      reviewed: { postedByUserId: string; listingCode: string; title: string; reviewerFeedback: string | null },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      await lockListingOwner(tx, eq(listings.id, id));
      const [row] = await tx
        .update(listings)
        .set({
          status,
          reviewedBy,
          reviewerFeedback,
          reviewedAt: new Date(),
          // An approved agent's listing goes live now; an owner's keeps its date.
          // Either way its 60 days start now, not from when it was written.
          ...(status === 'published'
            ? { publishedAt: sql`coalesce(${listings.publishedAt}, now())`, ...freshPeriod() }
            : {}),
        })
        .where(and(eq(listings.id, id), AWAITING_REVIEW))
        .returning(SELECT_LISTING);

      if (row === undefined) return null;
      if (alsoInTransaction) {
        await alsoInTransaction(tx, {
          postedByUserId: row.postedByUserId,
          listingCode: row.listingCode,
          title: row.title,
          reviewerFeedback: row.reviewerFeedback ?? null,
        });
      }
      return row;
    });
  }

  /**
   * An admin's take-down, for any listing the public can reach or could again:
   * live, paused, sold or rented, hidden by reports, or expired (so it cannot
   * be renewed). Open reports on it close in the same transaction.
   *
   * The row is locked before it changes so the audit can say what the listing was; null
   * when it is in none of those states, including after a take-down.
   */
  async takeDown(
    id: string,
    reviewedBy: string,
    reviewerFeedback: string,
    /** Runs in this transaction once the listing is down. */
    alsoInTransaction?: (
      tx: Executor,
      listing: { postedByUserId: string; listingCode: string; title: string; reviewerFeedback: string },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      await lockListingOwner(tx, eq(listings.id, id));
      const [before] = await tx
        .select({ status: listings.status })
        .from(listings)
        .where(and(eq(listings.id, id), inArray(listings.status, TAKE_DOWN_FROM)))
        .for('update');
      if (before === undefined) return null;

      const [row] = await tx
        .update(listings)
        .set({ status: 'rejected', reviewedBy, reviewerFeedback, reviewedAt: new Date() })
        .where(eq(listings.id, id))
        .returning(SELECT_LISTING);

      const closed = await tx
        .update(listingReports)
        .set({ resolvedAt: new Date(), resolvedBy: reviewedBy, resolution: 'taken_down' })
        .where(and(eq(listingReports.listingId, id), isNull(listingReports.resolvedAt)))
        .returning({ id: listingReports.id });

      await alsoInTransaction?.(tx, {
        postedByUserId: row!.postedByUserId,
        listingCode: row!.listingCode,
        title: row!.title,
        reviewerFeedback,
      });
      return { listing: row!, previousStatus: before.status, reportsClosed: closed.length };
    });
  }
}

/** Every state an admin can take a listing down from. */
const TAKE_DOWN_FROM: ListingStatus[] = ['published', 'paused', 'unavailable', 'under_review', 'expired'];

/** "2,3" is two or three bedrooms; 4 stands for four or more. */
/** Whitefield, Marathahalli → either place, in the title or the locality. Three at most. */
function textMatch(q: string | undefined) {
  const terms = (q ?? '')
    .split(',')
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, MAX_PLACES);
  if (!terms.length) return undefined;

  // Public text only: tower, directions, unit number and exact address are never searched.
  // None of these columns has a trigram index, so a text search is only as cheap as the
  // city filter beside it; the web always sends a city.
  return or(
    ...terms.flatMap((term) => [
      ilike(listings.title, `%${term}%`),
      ilike(listings.localityPublic, `%${term}%`),
      ilike(listings.projectName, `%${term}%`),
      ilike(listings.subLocality, `%${term}%`),
      ilike(listings.landmark, `%${term}%`),
      ilike(listings.pgName, `%${term}%`),
      // A pincode is typed whole: six digits match exactly (listings_pincode_idx), never as a substring.
      /^\d{6}$/.test(term) ? eq(listings.pincode, term) : undefined,
    ]),
  );
}

/** `@>` needs every key, `&&` any one; amenities are public listing text, so this is safe to filter on. */
function amenitiesMatch(keys: string[] | undefined, mode: ListingSearch['amenitiesMatch']) {
  if (!keys?.length) return undefined;
  const wanted = sql`array[${sql.join(keys.map((key) => sql`${key}`), sql`, `)}]::text[]`;
  return mode === 'any' ? sql`${listings.amenities} && ${wanted}` : sql`${listings.amenities} @> ${wanted}`;
}

function bedroomsMatch(wanted: number[] | undefined) {
  if (!wanted?.length) return undefined;

  const exact = wanted.filter((count) => count < 4);
  return or(
    exact.length ? inArray(listings.bedrooms, exact) : undefined,
    wanted.includes(4) ? gte(listings.bedrooms, 4) : undefined,
  );
}

/** A photo or floor plan, but only if it belongs to this listing — ids are not trusted alone. */
function onListing(listingId: string, photoId: string) {
  return and(
    eq(listingMedia.id, photoId),
    eq(listingMedia.listingId, listingId),
    inArray(listingMedia.kind, IMAGE_KINDS),
  );
}

/** After the cover went: the oldest live photo takes over, if there is one. */
async function handCoverOn(tx: Pick<NodePgDatabase, 'select' | 'update'>, listingId: string) {
  const [next] = await tx
    .select({ id: listingMedia.id })
    .from(listingMedia)
    .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, 'photo'), isNull(listingMedia.removedAt)))
    .orderBy(asc(listingMedia.sortOrder), asc(listingMedia.createdAt))
    .limit(1);
  if (next) {
    await tx
      .update(listingMedia)
      .set({ isCover: true })
      .where(and(eq(listingMedia.id, next.id), isNull(listingMedia.removedAt)));
  }
}

/**
 * Locks the account of the listing's poster. Take it before anything that
 * locks the listing in a transaction that also writes to the poster: account
 * deletion locks them in that order, and a notification locks the account
 * through its foreign key, so the other way round the two can deadlock.
 *
 * Reading the poster without a lock is safe, as a listing never changes hands.
 * Its status can change while this waits: check it afterwards, under the
 * listing's own lock. False when the account is deleted or suspended.
 */
export async function lockListingOwner(tx: Executor, listing: SQL): Promise<boolean> {
  const [row] = await tx.select({ ownerId: listings.postedByUserId }).from(listings).where(listing);
  return row !== undefined && lockActiveAccount(tx, row.ownerId);
}

/**
 * Every write to a listing's photos takes this lock first, so cover changes
 * never interleave. The poster's account comes before the listing.
 */
async function lockListing(tx: Executor, listingId: string) {
  await lockListingOwner(tx, eq(listings.id, listingId));
  await tx.select({ id: listings.id }).from(listings).where(eq(listings.id, listingId)).for('update');
}
