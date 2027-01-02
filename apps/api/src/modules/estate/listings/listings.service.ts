import type { Logger } from 'pino';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { listingExpired, listingExpiring } from '../../notifications/listing-expiry-messages.js';
import { savedListingPriceDrop, savedListingUnavailable } from '../../notifications/saved-listing-messages.js';
import { listingPhotoRemoved, listingReviewed, listingTakenDown } from '../../notifications/review-messages.js';
import type {
  Listing,
  ListingAmenity,
  ListingSearchResult,
  ListingVoiceOver,
  PublicListing,
  UnavailableListing,
  Shortlist,
  SimilarListings,
  ModerateListingRequest,
  ModerationQueueItem,
  ModerationResult,
  OwnedListing as OwnListing,
  RemoveListingPhotoRequest,
  SetListingAvailabilityRequest,
  SetListingPausedRequest,
  StartListingDraftRequest,
  SubmitListingRequest,
  TakeDownListingRequest,
  UpdateListingRequest,
} from '@buybuild/contracts/types';
import type { ListingTextField } from '@buybuild/contracts/contact-details';
import { zListingAmenity } from '@buybuild/contracts/schemas';

import type { AuditRepository } from '../../admin/audit.repository.js';
import type { ReferralService } from '../../referral/referral.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../../platform/http/app-error.js';
import { AUDIO_EXTENSION_FOR as VOICE_OVER_TYPES, type StorageService } from '../../../platform/storage/storage.service.js';
import { indianMobileOrRefuse } from '../../identity/identity.service.js';
import type { PgRoomOption, VisitAvailability } from '../estate.schema.js';
import {
  EXPIRY_NOTICE_DAYS,
  LISTING_EXPIRY_DAYS,
  type EstateRepository,
  type ImageKind,
  type ListingDetails,
  type ListingStatus,
  type PhotoTag,
  type TenantKind,
} from './listings.repository.js';
import { assertPriceLimits } from './listing-price-rules.js';
import { assertListingText, contactProblem, youTubeUrlOrThrow } from './listing-text-rules.js';

type Repository = Pick<
  EstateRepository,
  | 'findPublishedByCode'
  | 'findVideo'
  | 'findContactSubject'
  | 'listCodesPostedBy'
  | 'listLiveCodesOf'
  | 'searchPublished'
  | 'create'
  | 'findAwaitingReview'
  | 'findOwned'
  | 'findOwnedListing'
  | 'listForUser'
  | 'countForUser'
  | 'moveStatus'
  | 'dueForExpiry'
  | 'takeExpiryStep'
  | 'publishDraft'
  | 'findOwnedFull'
  | 'updateOwned'
  | 'listAwaitingReview'
  | 'listMediaFor'
  | 'removePhotoByAdmin'
  | 'listPhotos'
  | 'setModerationResult'
  | 'takeDown'
  | 'addToShortlist'
  | 'removeFromShortlist'
  | 'listShortlist'
  | 'findSimilarTo'
  | 'recordView'
  | 'findUnavailableStub'
  | 'listShortlistStubs'
  | 'deleteOwned'
  | 'findPosterPhone'
  | 'notifySavers'
>;

type Row = Awaited<ReturnType<EstateRepository['create']>>;

/** Money is a bigint column; the checks and the contract both speak numbers. */
const KNOWN_AMENITIES: ReadonlySet<string> = new Set(zListingAmenity.options);
const isListingAmenity = (value: string): value is ListingAmenity => KNOWN_AMENITIES.has(value);

function numberOrNull(value: bigint | null): number | null {
  return value === null ? null : Number(value);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const RENEWABLE: readonly ListingStatus[] = ['published', 'expired'];
/** Where publishing leaves a draft: live, or waiting for an admin. */
const ALREADY_PUBLISHED: ReadonlySet<string> = new Set<ListingStatus>(['published', 'pending_review']);

/**
 * When a live listing leaves search: 60 days after it was confirmed, but never
 * sooner than 7 days after this period's reminder. If that reminder is due and
 * not yet sent (the job was down), the earliest is a week from now, not a date
 * already past. Null when not live.
 */
function expiresAt(
  row: Pick<Row, 'status' | 'confirmedAt' | 'expiryRemindedAt'>,
  now = Date.now(),
): string | null {
  if (row.status !== 'published') return null;
  const confirmed = row.confirmedAt.getTime();
  const end = confirmed + LISTING_EXPIRY_DAYS * DAY_MS;
  const reminded = row.expiryRemindedAt;
  const notice = EXPIRY_NOTICE_DAYS * DAY_MS;
  const afterNotice =
    reminded && reminded > row.confirmedAt
      ? reminded.getTime() + notice
      : now >= end - notice
        ? now + notice
        : 0;
  return new Date(Math.max(end, afterNotice)).toISOString();
}

function toListing(row: Row): Listing {
  return {
    expiresAt: expiresAt(row),
    possessionStatus: row.possessionStatus as Listing['possessionStatus'],
    reraNumber: row.reraNumber,
    id: row.id,
    listingCode: row.listingCode,
    title: row.title,
    purpose: row.purpose,
    propertyType: row.propertyType,
    status: row.status,
    localityPublic: row.localityPublic,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    latitude: row.latitude,
    longitude: row.longitude,
    furnishing: row.furnishing,
    furnishingItems: row.furnishingItems,
    salePricePaise: row.salePricePaise === null ? null : Number(row.salePricePaise),
    monthlyRentPaise: row.monthlyRentPaise === null ? null : Number(row.monthlyRentPaise),
    referralCode: row.referralCode,
    reviewerFeedback: row.reviewerFeedback,
    isVerified: row.isVerified,
    createdAt: row.createdAt.toISOString(),
  };
}

/** One listing's media, from `listMediaFor`, as staff judge it: in review, and when reported. */
export function reviewMedia(
  own: Awaited<ReturnType<EstateRepository['listMediaFor']>>,
): Pick<ModerationQueueItem, 'photos' | 'video' | 'voiceOver'> {
  const video = own.find((item) => item.kind === 'video');
  const voiceOver = own.find((item) => item.kind === 'voice_over');
  return {
    // Live photos, then live floor plans, each with its id, so a moderator can remove one.
    photos: [
      ...own.filter((item) => item.kind === 'photo'),
      ...own.filter((item) => item.kind === 'floor_plan'),
    ].map(({ id, url, isCover, kind, tag }) => ({
      id,
      url,
      isCover,
      kind: kind as ImageKind,
      tag: tag as PhotoTag | null,
    })),
    // Only a finished MP4 or WebM, as on the public page.
    video:
      video && (video.contentType === 'video/mp4' || video.contentType === 'video/webm')
        ? { id: video.id, url: video.url, contentType: video.contentType }
        : null,
    voiceOver:
      voiceOver && VOICE_OVER_TYPES.has(voiceOver.contentType ?? '')
        ? {
            id: voiceOver.id,
            url: voiceOver.url,
            contentType: voiceOver.contentType as ListingVoiceOver['contentType'],
          }
        : null,
  };
}

export type PublicRow = Awaited<ReturnType<EstateRepository['searchPublished']>>['rows'][number];

/** The poster's standing in a buyer's words. Who they are stays private. */
const LISTED_BY: Record<PublicRow['relationship'], NonNullable<PublicListing['listedBy']>> = {
  owner: 'owner',
  authorized_agent: 'agent',
  exclusive_agent: 'agent',
  developer_rep: 'builder',
};

/** Shared with place pages, so a listing reads the same wherever it is shown. */
export function toPublicListing(row: PublicRow): PublicListing {
  return {
    id: row.id,
    listingCode: row.listingCode,
    title: row.title,
    description: row.description,
    videoUrl: row.videoUrl,
    purpose: row.purpose,
    propertyType: row.propertyType,
    localityPublic: row.localityPublic,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    latitude: row.latitude,
    longitude: row.longitude,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    balconies: row.balconies,
    builtUpAreaSqft: row.builtUpAreaSqft,
    carpetAreaSqft: row.carpetAreaSqft,
    superBuiltUpAreaSqft: row.superBuiltUpAreaSqft,
    propertySubtype: row.propertySubtype,
    locatedIn: (row.locatedIn ?? undefined) as PublicListing['locatedIn'],
    // Absent rather than null, as with locatedIn: the contract's enums are not nullable.
    transactionType: (row.transactionType ?? undefined) as PublicListing['transactionType'],
    rentMode: (row.rentMode ?? undefined) as PublicListing['rentMode'],
    occupancy: (row.occupancy ?? undefined) as PublicListing['occupancy'],
    areaUnit: (row.areaUnit ?? undefined) as PublicListing['areaUnit'],
    subLocality: row.subLocality,
    landmark: row.landmark,
    towerName: row.towerName,
    projectName: row.projectName,
    directions: row.directions,
    bedroomSizes: row.bedroomSizes,
    flooring: row.flooring as NonNullable<PublicListing['flooring']>,
    otherRooms: row.otherRooms as NonNullable<PublicListing['otherRooms']>,
    overlooking: row.overlooking as NonNullable<PublicListing['overlooking']>,
    priceIncludes: row.priceIncludes as NonNullable<PublicListing['priceIncludes']>,
    utilitiesIncluded: row.utilitiesIncluded as NonNullable<PublicListing['utilitiesIncluded']>,
    rentOffers: row.rentOffers as NonNullable<PublicListing['rentOffers']>,
    kitchenType: (row.kitchenType ?? undefined) as PublicListing['kitchenType'],
    currentCondition: (row.currentCondition ?? undefined) as PublicListing['currentCondition'],
    priceDisplay: (row.priceDisplay ?? undefined) as PublicListing['priceDisplay'],
    maintenancePeriod: (row.maintenancePeriod ?? undefined) as PublicListing['maintenancePeriod'],
    parkingCharges: (row.parkingCharges ?? undefined) as PublicListing['parkingCharges'],
    paintingCharges: (row.paintingCharges ?? undefined) as PublicListing['paintingCharges'],
    coveredParking: row.coveredParking,
    openParking: row.openParking,
    brokerageBp: row.brokerageBp,
    membershipChargePaise: row.membershipChargePaise,
    expectedRentalPaise: row.expectedRentalPaise,
    isUnderLoan: row.isUnderLoan,
    hasSimilarUnits: row.hasSimilarUnits,
    isDepositNegotiable: row.isDepositNegotiable,
    zoneType: (row.zoneType ?? undefined) as PublicListing['zoneType'],
    locationHub: (row.locationHub ?? undefined) as PublicListing['locationHub'],
    buildingType: (row.buildingType ?? undefined) as PublicListing['buildingType'],
    pantry: (row.pantry ?? undefined) as PublicListing['pantry'],
    electricityConnection: (row.electricityConnection ?? undefined) as PublicListing['electricityConnection'],
    sewage: (row.sewage ?? undefined) as PublicListing['sewage'],
    foodCharges: (row.foodCharges ?? undefined) as PublicListing['foodCharges'],
    pgManagedBy: (row.pgManagedBy ?? undefined) as PublicListing['pgManagedBy'],
    flatmateRoomType: (row.flatmateRoomType ?? undefined) as PublicListing['flatmateRoomType'],
    locatedNear: row.locatedNear as NonNullable<PublicListing['locatedNear']>,
    constructionTypes: row.constructionTypes as NonNullable<PublicListing['constructionTypes']>,
    weekendMeals: row.weekendMeals as NonNullable<PublicListing['weekendMeals']>,
    pgRentIncludes: row.pgRentIncludes as NonNullable<PublicListing['pgRentIncludes']>,
    commonAreas: row.commonAreas as NonNullable<PublicListing['commonAreas']>,
    allowedInHouse: row.allowedInHouse as NonNullable<PublicListing['allowedInHouse']>,
    pgServices: row.pgServices as NonNullable<PublicListing['pgServices']>,
    flatmateRoomFeatures: row.flatmateRoomFeatures as NonNullable<PublicListing['flatmateRoomFeatures']>,
    idealFor: row.idealFor as NonNullable<PublicListing['idealFor']>,
    currentBusiness: row.currentBusiness as NonNullable<PublicListing['currentBusiness']>,
    seatsMin: row.seatsMin,
    seatsMax: row.seatsMax,
    cabins: row.cabins,
    meetingRooms: row.meetingRooms,
    passengerLifts: row.passengerLifts,
    serviceLifts: row.serviceLifts,
    staircases: row.staircases,
    privateWashrooms: row.privateWashrooms,
    sharedWashrooms: row.sharedWashrooms,
    entranceWidthFt: row.entranceWidthFt,
    ceilingHeightFt: row.ceilingHeightFt,
    floorsAllowed: row.floorsAllowed,
    openSides: row.openSides,
    roadWidthFt: row.roadWidthFt,
    leaseDurationYears: row.leaseDurationYears,
    leaseYearsRemaining: row.leaseYearsRemaining,
    pgTotalBeds: row.pgTotalBeds,
    pgNoticeDays: row.pgNoticeDays,
    pgLockInDays: row.pgLockInDays,
    plotLengthFt: row.plotLengthFt,
    plotBreadthFt: row.plotBreadthFt,
    expectedRoiBp: row.expectedRoiBp,
    rentEscalationBp: row.rentEscalationBp,
    currentLeaseRentPaise: row.currentLeaseRentPaise,
    foodChargePaise: row.foodChargePaise,
    moveInChargePaise: row.moveInChargePaise,
    electricityChargePaise: row.electricityChargePaise,
    willModifyInteriors: row.willModifyInteriors,
    isCornerProperty: row.isCornerProperty,
    isMainRoadFacing: row.isMainRoadFacing,
    hasFireNoc: row.hasFireNoc,
    hasOccupancyCertificate: row.hasOccupancyCertificate,
    isPreLeased: row.isPreLeased,
    isDgUpsIncluded: row.isDgUpsIncluded,
    isManagerOnSite: row.isManagerOnSite,
    isAllInclusivePrice: row.isAllInclusivePrice,
    isTaxExcluded: row.isTaxExcluded,
    bookingAmountPaise: row.bookingAmountPaise,
    annualDuesPaise: row.annualDuesPaise,
    plotAreaSqft: row.plotAreaSqft,
    furnishing: row.furnishing,
    propertyAgeYears: row.propertyAgeYears,
    totalFloors: row.totalFloors,
    propertyFloor: row.propertyFloor,
    facing: row.facing,
    ownershipType: row.ownershipType as PublicListing['ownershipType'],
    parking: row.parking,
    // Known keys only: a listing from before the list was enforced may hold free text.
    amenities: row.amenities.filter(isListingAmenity),
    furnishingItems: row.furnishingItems,
    salePricePaise: row.salePricePaise === null ? null : Number(row.salePricePaise),
    monthlyRentPaise: row.monthlyRentPaise === null ? null : Number(row.monthlyRentPaise),
    maintenancePaise: row.maintenancePaise === null ? null : Number(row.maintenancePaise),
    securityDepositPaise:
      row.securityDepositPaise === null ? null : Number(row.securityDepositPaise),
    isPriceNegotiable: row.isPriceNegotiable,
    availableFrom: row.availableFrom,
    preferredTenants: row.preferredTenants as TenantKind[],
    nonVegAllowed: row.nonVegAllowed,
    petsAllowed: row.petsAllowed,
    isMaintenanceIncluded: row.isMaintenanceIncluded,
    waterSupply: row.waterSupply as PublicListing['waterSupply'],
    hasGatedSecurity: row.hasGatedSecurity,
    lockInMonths: row.lockInMonths,
    noticeMonths: row.noticeMonths,
    possessionStatus: row.possessionStatus as PublicListing['possessionStatus'],
    reraNumber: row.reraNumber,
    shareWithAgents: row.shareWithAgents,
    // Absent, not null, as with locatedIn: an object $ref is not nullable in the contract.
    visitAvailability: row.visitAvailability ?? undefined,
    legalDocs: row.legalDocs ?? undefined,
    reraApproved: row.reraApproved,
    // Absent, not null: the generated contract does not let an enum be null (as with locatedIn).
    pgFor: (row.pgFor ?? undefined) as PublicListing['pgFor'],
    pgSuitableFor: row.pgSuitableFor as NonNullable<PublicListing['pgSuitableFor']>,
    meals: row.meals as NonNullable<PublicListing['meals']>,
    // A time column reads back as HH:MM:SS; the contract speaks HH:MM.
    gateClosesAt: row.gateClosesAt == null ? null : row.gateClosesAt.slice(0, 5),
    guestsAllowed: row.guestsAllowed,
    pgName: row.pgName,
    pgRoomOptions: row.pgRoomOptions,
    listedBy: LISTED_BY[row.relationship],
    postedByVerifiedOwner: row.postedByVerifiedOwner,
    postedByApprovedAgent: row.postedByApprovedAgent,
    sellerName: row.sellerName ?? null,
    // Raw SQL hands back a string or a Date depending on the driver path; a
    // poster with no account row (or an older caller's row) has none.
    sellerSince: row.sellerSince == null ? null : new Date(row.sellerSince).toISOString(),
    postedByBnbVerifiedAgent: row.postedByBnbVerifiedAgent,
    isVerified: row.isVerified,
    isAvailable: row.status === 'published',
    coverImageUrl: row.coverImageUrl,
    publishedAt: row.publishedAt === null ? null : row.publishedAt.toISOString(),
  };
}

/** A paused or expired listing as its public stub; only rows of those two statuses reach here. */
function toUnavailable(row: {
  listingCode: string;
  title: string;
  city: string;
  localityPublic: string;
  propertyType: string;
  status: string;
}): UnavailableListing {
  const { status, ...stub } = row;
  return { ...stub, reason: status === 'expired' ? 'expired' : 'paused' };
}

/**
 * What a listing must hold together, whether it is being posted or corrected.
 *
 * An edit arrives as a patch, so these are checked against the merged result:
 * sending a carpet area alone must still be refused if it is larger than the
 * built-up area already stored.
 */
interface ListingShape {
  purpose: 'sale' | 'rent';
  salePricePaise?: number | null;
  monthlyRentPaise?: number | null;
  propertyFloor?: number | null;
  totalFloors?: number | null;
  carpetAreaSqft?: number | null;
  builtUpAreaSqft?: number | null;
  superBuiltUpAreaSqft?: number | null;
  propertyType?: string;
  propertySubtype?: string | null;
  locatedIn?: string | null;
  ownershipType?: string | null;
  transactionType?: string | null;
  rentMode?: string | null;
  occupancy?: string | null;
  relationship?: string;
  expectedRentalPaise?: number | null;
  priceIncludes?: readonly string[] | null;
  isDepositNegotiable?: boolean | null;
  utilitiesIncluded?: readonly string[] | null;
  parkingCharges?: string | null;
  paintingCharges?: string | null;
  rentOffers?: readonly string[] | null;
  brokerageBp?: number | null;
  noBrokerResponses?: boolean | null;
  possessionStatus?: string | null;
  reraNumber?: string | null;
  isExclusive?: boolean | null;
  shareWithAgents?: boolean;
}

const said = (list: readonly string[] | null | undefined) => (list?.length ?? 0) > 0;

/** The narrower kinds each property type may name; types not listed take none. */
export const PROPERTY_SUBTYPES: Readonly<Record<string, readonly string[]>> = {
  commercial_office: ['ready_to_move', 'bare_shell', 'co_working'],
  commercial_shop: ['shop', 'showroom'],
  plot: ['residential', 'commercial', 'agricultural', 'industrial'],
  agricultural: ['agricultural'],
  warehouse: ['warehouse', 'cold_storage'],
  industrial: ['factory', 'manufacturing', 'industrial_building', 'industrial_shed'],
};

/** A point is a pair: half of one places the property nowhere. */
function assertWholePoint(latitude: number | null | undefined, longitude: number | null | undefined): void {
  if ((latitude === undefined) !== (longitude === undefined) || (latitude === null) !== (longitude === null)) {
    throw new BadRequestError('LOCATION_INCOMPLETE', 'Send latitude and longitude together');
  }
}

const RERA_MAX = 60;

/** As projects store it: trimmed and upper-cased, blank as none. Undefined stays "not sent". */
function normaliseRera(value: string | null | undefined): string | null | undefined {
  if (value == null) return value;
  const trimmed = value.trim().toUpperCase();
  if (trimmed.length > RERA_MAX) {
    throw new BadRequestError('RERA_TOO_LONG', `A RERA number is at most ${RERA_MAX} characters`);
  }
  return trimmed === '' ? null : trimmed;
}

/** V5: a window needs both ends, in order; all day needs none. */
function assertVisitAvailability(value: VisitAvailability | null | undefined): void {
  if (value == null) return;
  if (value.allDay) {
    if (value.from !== undefined || value.to !== undefined) {
      throw new BadRequestError('INVALID_VISIT_TIMES', 'Available all day needs no start or end time');
    }
    return;
  }
  if (!value.from || !value.to) {
    throw new BadRequestError('INVALID_VISIT_TIMES', 'Give a start and an end time, or choose all day');
  }
  // HH:MM compares correctly as text.
  if (value.from >= value.to) {
    throw new BadRequestError('INVALID_VISIT_TIMES', 'The start time must be before the end time');
  }
}

/**
 * An under-construction sale names its project's RERA registration. Apart
 * from assertCoherent because an edit checks it only when it touches
 * possession or the number: listings posted before this rule must still take
 * a title fix.
 */
function assertRera(listing: ListingShape): void {
  if (listing.purpose === 'sale' && listing.possessionStatus === 'under_construction' && listing.reraNumber == null) {
    throw new BadRequestError('RERA_REQUIRED', 'An under-construction sale needs its RERA registration number');
  }
}

/** `priced` is false while a listing is a draft: it needs its price only to be published. */
function assertCoherent(listing: ListingShape, priced = true): void {
  if (listing.propertySubtype != null && listing.propertyType !== undefined) {
    if (!(PROPERTY_SUBTYPES[listing.propertyType] ?? []).includes(listing.propertySubtype)) {
      throw new BadRequestError('INVALID_SUBTYPE', 'That kind does not fit this property type');
    }
  }
  // The big portals also ask it of commercial space for rent (freehold, leasehold...); homes for rent stay refused.
  const isCommercialRent =
    listing.purpose === 'rent' && listing.propertyType !== undefined && COMMERCIAL_TYPES.has(listing.propertyType);
  if (listing.ownershipType != null && listing.purpose !== 'sale' && !isCommercialRent) {
    throw new BadRequestError(
      'OWNERSHIP_FOR_SALE_ONLY',
      'Ownership type is only asked of a property for sale, or commercial space for rent',
    );
  }
  if (listing.locatedIn != null && listing.propertyType !== undefined && listing.propertyType !== 'commercial_shop') {
    throw new BadRequestError('INVALID_LOCATED_IN', 'Only a shop or showroom says where it is located');
  }
  if (listing.transactionType != null && listing.purpose !== 'sale') {
    throw new BadRequestError('TRANSACTION_FOR_SALE_ONLY', 'New or resale is only asked of a property for sale');
  }
  if (listing.reraNumber != null && listing.purpose !== 'sale') {
    throw new BadRequestError('RERA_FOR_SALE_ONLY', 'A RERA number is only asked of a property for sale');
  }
  if ((listing.expectedRentalPaise != null || said(listing.priceIncludes)) && listing.purpose !== 'sale') {
    throw new BadRequestError('SALE_TERMS_FOR_SALE_ONLY', 'Expected rental and price inclusions are only asked of a sale');
  }
  if (listing.brokerageBp != null && listing.relationship === 'owner') {
    throw new BadRequestError('BROKERAGE_FOR_AGENTS_ONLY', 'Only an agent or builder charges brokerage');
  }
  if (listing.noBrokerResponses && listing.relationship !== undefined && listing.relationship !== 'owner') {
    throw new BadRequestError('NO_BROKERS_FOR_OWNERS_ONLY', 'Only an owner can turn brokers away');
  }
  // False counts as given: an agent cannot answer the owner's question either way.
  if (listing.isExclusive != null && listing.relationship !== undefined && listing.relationship !== 'owner') {
    throw new BadRequestError('EXCLUSIVE_FOR_OWNERS_ONLY', 'Only an owner can say they post this only on Buy N Build');
  }
  if (listing.shareWithAgents === false && listing.relationship !== undefined && listing.relationship !== 'owner') {
    throw new BadRequestError('AGENT_CHOICE_FOR_OWNERS_ONLY', 'Only an owner can ask not to be contacted by agents');
  }
  const rentTerms =
    listing.rentMode != null ||
    listing.occupancy != null ||
    listing.isDepositNegotiable != null ||
    listing.parkingCharges != null ||
    listing.paintingCharges != null ||
    said(listing.utilitiesIncluded) ||
    said(listing.rentOffers);
  if (rentTerms && listing.purpose !== 'rent') {
    throw new BadRequestError('RENT_TERMS_FOR_RENT_ONLY', 'Rent or lease, whole or shared, is only asked of a rental');
  }
  // A sale needs a price and a rental needs a rent; the database enforces this
  // too, but a 400 here reads better than a constraint violation.
  if (priced && listing.purpose === 'sale' && listing.salePricePaise == null) {
    throw new BadRequestError('PRICE_REQUIRED', 'A sale listing needs a sale price');
  }
  if (priced && listing.purpose === 'rent' && listing.monthlyRentPaise == null) {
    throw new BadRequestError('RENT_REQUIRED', 'A rental listing needs a monthly rent');
  }
  if (
    listing.propertyFloor != null &&
    listing.totalFloors != null &&
    listing.propertyFloor > listing.totalFloors
  ) {
    throw new BadRequestError(
      'FLOOR_ABOVE_BUILDING',
      `Floor ${listing.propertyFloor} is above the building's ${listing.totalFloors} floors`,
    );
  }
  const roofedArea = listing.builtUpAreaSqft ?? listing.superBuiltUpAreaSqft;
  if (listing.carpetAreaSqft != null && roofedArea != null && listing.carpetAreaSqft > roofedArea) {
    throw new BadRequestError(
      'CARPET_LARGER_THAN_BUILT_UP',
      'Carpet area is the floor inside the walls, so it cannot be larger than the built-up area',
    );
  }
}

/** Each kind of property's own details, and the purpose they belong to (part 1c). */
const COMMERCIAL_TYPES = new Set(['commercial_office', 'commercial_shop', 'warehouse', 'industrial', 'hospitality', 'other_commercial']);
const LAND_TYPES = new Set(['plot', 'agricultural']);
const COMMERCIAL_ONLY = ['zoneType', 'locationHub', 'buildingType', 'pantry', 'seatsMin', 'seatsMax', 'cabins', 'meetingRooms', 'passengerLifts', 'serviceLifts', 'staircases', 'privateWashrooms', 'sharedWashrooms', 'entranceWidthFt', 'ceilingHeightFt', 'locatedNear', 'idealFor', 'currentBusiness', 'hasFireNoc', 'hasOccupancyCertificate', 'willModifyInteriors'] as const;
const PLOT_ONLY = ['plotLengthFt', 'plotBreadthFt', 'floorsAllowed', 'constructionTypes', 'electricityConnection', 'sewage', 'reraApproved'] as const;
const PG_ONLY = ['pgTotalBeds', 'weekendMeals', 'foodCharges', 'foodChargePaise', 'pgRentIncludes', 'moveInChargePaise', 'electricityChargePaise', 'pgNoticeDays', 'pgLockInDays', 'commonAreas', 'pgServices', 'pgManagedBy', 'isManagerOnSite'] as const;
const FLATMATES_ONLY = ['flatmateRoomType', 'flatmateRoomFeatures'] as const;
const SALE_ONLY = ['isPreLeased', 'currentLeaseRentPaise', 'leaseYearsRemaining', 'expectedRoiBp'] as const;
const RENT_ONLY = ['leaseDurationYears', 'rentEscalationBp', 'isDgUpsIncluded', 'allowedInHouse'] as const;
/** Who shows it and a second number: not asked of a PG, flatmates or plot/land (V6, V7). */
const SHOWING = ['shownBy', 'secondaryPhone'] as const;
const SALE_DOCS = ['legalDocs'] as const;
const noShowing = (type: string, occupancy?: string | null) =>
  LAND_TYPES.has(type) || type === 'pg' || occupancy === 'flatmates';

/** A value the poster actually gave: not left out, not null, not an empty list. */
function given(value: unknown): boolean {
  return value != null && !(Array.isArray(value) && value.length === 0);
}

/**
 * Refuses details that belong to another kind of property or purpose. On an
 * edit only the patch is checked, against the type the listing ends up with.
 */
function assertKindDetails(
  fields: Readonly<Record<string, unknown>>,
  kind: { purpose: 'sale' | 'rent'; propertyType?: string | null; occupancy?: string | null },
): void {
  const any = (keys: readonly string[]) => keys.some((key) => given(fields[key]));
  const type = kind.propertyType ?? '';
  if (any(COMMERCIAL_ONLY) && !COMMERCIAL_TYPES.has(type)) {
    throw new BadRequestError('COMMERCIAL_DETAILS_ONLY', 'Those details are only asked of a commercial property');
  }
  if (any(PLOT_ONLY) && !LAND_TYPES.has(type)) {
    throw new BadRequestError('PLOT_DETAILS_ONLY', 'Those details are only asked of a plot or land');
  }
  if (any(PG_ONLY) && type !== 'pg') {
    throw new BadRequestError('NOT_A_PG', 'Only a PG has room options and says who it is for');
  }
  if (any(FLATMATES_ONLY) && kind.occupancy !== 'flatmates') {
    throw new BadRequestError('FLATMATE_DETAILS_ONLY', 'Room details are only asked when looking for a flatmate');
  }
  if (any(SALE_ONLY) && kind.purpose !== 'sale') {
    throw new BadRequestError('SALE_TERMS_FOR_SALE_ONLY', 'Lease and return details are only asked of a sale');
  }
  if (any(RENT_ONLY) && kind.purpose !== 'rent') {
    throw new BadRequestError('RENT_TERMS_FOR_RENT_ONLY', 'Lease terms and house rules are only asked of a rental');
  }
  if (any(SHOWING) && noShowing(type, kind.occupancy)) {
    throw new BadRequestError(
      'SHOWING_DETAILS_NOT_ASKED',
      'Who shows the property and a second number are not asked of a PG, a flatmate listing or a plot',
    );
  }
  if (any(SALE_DOCS) && kind.purpose !== 'sale') {
    throw new BadRequestError('LEGAL_DOCS_FOR_SALE_ONLY', 'Documents held are only asked of a property for sale');
  }
  const roi = fields.expectedRoiBp;
  if (typeof roi === 'number' && (roi < 0 || roi > 2000)) {
    throw new BadRequestError('ROI_OUT_OF_RANGE', 'Expected return is between 0 and 20% a year');
  }
}

/** The details a listing of this kind does not own: cleared when an edit changes its type or occupancy. */
function staleKindDetails(kind: { propertyType?: string | null; occupancy?: string | null }): Array<keyof ListingDetails> {
  const type = kind.propertyType ?? '';
  return [
    ...(COMMERCIAL_TYPES.has(type) ? [] : COMMERCIAL_ONLY),
    ...(LAND_TYPES.has(type) ? [] : PLOT_ONLY),
    ...(type === 'pg' ? [] : PG_ONLY),
    ...(kind.occupancy === 'flatmates' ? [] : FLATMATES_ONLY),
    ...(noShowing(type, kind.occupancy) ? SHOWING : []),
  ];
}

/**
 * Owners go live at once; an agent's or builder's listing waits for an admin
 * (decided 2026-12-11). The repository also holds back an owner who had a
 * listing taken down lately.
 */
function goesLiveAs(relationship: string): 'published' | 'pending_review' {
  return relationship === 'owner' ? 'published' : 'pending_review';
}

/** Listings and drafts one account may hold at once. A professional lists for many owners. */
export const OWNER_LISTING_CAP = 20;
export const PROFESSIONAL_LISTING_CAP = 200;

/**
 * Who is registered as an agent or builder, any application status: referral
 * owns the applications, so it answers, as it does for reveals.
 */
export interface Professionals {
  isRegisteredProfessional(userId: string): Promise<boolean>;
}

type OwnedListing = NonNullable<Awaited<ReturnType<Repository['findOwned']>>>;

/** The listing an edit would leave: each field from the patch if it has one, else as stored. */
function mergedShape(current: OwnedListing, patch: UpdateListingRequest): ListingShape {
  return {
    purpose: current.purpose,
    salePricePaise: patch.salePricePaise ?? numberOrNull(current.salePricePaise),
    monthlyRentPaise: patch.monthlyRentPaise ?? numberOrNull(current.monthlyRentPaise),
    propertyFloor: patch.propertyFloor ?? current.propertyFloor,
    totalFloors: patch.totalFloors ?? current.totalFloors,
    carpetAreaSqft: patch.carpetAreaSqft ?? current.carpetAreaSqft,
    builtUpAreaSqft: patch.builtUpAreaSqft ?? current.builtUpAreaSqft,
    superBuiltUpAreaSqft: patch.superBuiltUpAreaSqft ?? current.superBuiltUpAreaSqft,
    propertyType: current.propertyType,
    propertySubtype: patch.propertySubtype ?? current.propertySubtype,
    locatedIn: patch.locatedIn ?? current.locatedIn,
    ownershipType: patch.ownershipType,
    transactionType: patch.transactionType ?? current.transactionType,
    rentMode: patch.rentMode ?? current.rentMode,
    occupancy: patch.occupancy ?? current.occupancy,
    relationship: current.relationship,
    expectedRentalPaise: patch.expectedRentalPaise ?? current.expectedRentalPaise,
    priceIncludes: patch.priceIncludes ?? current.priceIncludes,
    isDepositNegotiable: patch.isDepositNegotiable ?? current.isDepositNegotiable,
    utilitiesIncluded: patch.utilitiesIncluded ?? current.utilitiesIncluded,
    parkingCharges: patch.parkingCharges ?? current.parkingCharges,
    paintingCharges: patch.paintingCharges ?? current.paintingCharges,
    rentOffers: patch.rentOffers ?? current.rentOffers,
    brokerageBp: patch.brokerageBp ?? current.brokerageBp,
    noBrokerResponses: patch.noBrokerResponses ?? current.noBrokerResponses,
    possessionStatus: patch.possessionStatus ?? current.possessionStatus,
    // Null clears it, so only an absent field keeps what is stored.
    reraNumber: patch.reraNumber === undefined ? current.reraNumber : patch.reraNumber,
    isExclusive: patch.isExclusive ?? current.isExclusive,
    shareWithAgents: patch.shareWithAgents ?? current.shareWithAgents,
  };
}

type PgShape = {
  purpose: 'sale' | 'rent';
  propertyType?: string;
  pgFor?: string | null;
  pgRoomOptions?: readonly PgRoomOption[] | null;
};

/**
 * A PG rents beds: it is a rental, says who it takes, and lists one to six
 * kinds of room. Anything else carries none of that. Returns the monthly rent
 * a PG must store, the cheapest bed, so search and sorting price it per bed.
 * A draft (`complete` false) may not have its rooms or tenants yet.
 */
export function pgRent(listing: PgShape, complete = true): number | undefined {
  const options = listing.pgRoomOptions ?? [];
  if (listing.propertyType !== 'pg') {
    if (listing.pgFor != null || options.length > 0) {
      throw new BadRequestError('NOT_A_PG', 'Only a PG has room options and says who it is for');
    }
    return undefined;
  }
  if (listing.purpose !== 'rent') throw new BadRequestError('PG_RENT_ONLY', 'A PG is listed for rent');
  if (!complete && options.length === 0) return undefined;
  if (complete && listing.pgFor == null) {
    throw new BadRequestError('PG_FOR_REQUIRED', 'Say whether the PG is for men, women or anyone');
  }
  if (options.length < 1 || options.length > 6) {
    throw new BadRequestError('PG_ROOMS_REQUIRED', 'Add one to six kinds of room, each with its rent per bed');
  }
  const kinds = new Set(options.map((room) => `${room.sharing}/${Boolean(room.hasAttachedBath)}/${Boolean(room.hasAc)}`));
  if (kinds.size < options.length) {
    throw new BadRequestError('PG_ROOMS_REPEATED', 'Each kind of room appears once');
  }
  return Math.min(...options.map((room) => room.rentPaise));
}

/** The one price a buyer sees: the sale price, or the monthly rent. */
function priceOf(row: { purpose: string; salePricePaise: bigint | null; monthlyRentPaise: bigint | null }): number | null {
  return numberOrNull(row.purpose === 'sale' ? row.salePricePaise : row.monthlyRentPaise);
}

/** What the price was, when the edit made it strictly lower; otherwise null. */
function droppedFrom(
  before: Parameters<typeof priceOf>[0],
  after: Parameters<typeof priceOf>[0],
): number | null {
  const was = priceOf(before);
  const now = priceOf(after);
  return was !== null && now !== null && now < was ? was : null;
}

/** Taken down or archived listings are finished with; nothing more changes. */
const LOCKED_STATUSES = new Set(['rejected', 'archived']);

export class EstateService {
  /** Optional recorder — a missing log must never block a moderation call. */
  constructor(
    private readonly repository: Repository,
    private readonly audit?: Pick<AuditRepository, 'record'>,
    /** Optional so existing tests construct the service unchanged. */
    private readonly notifications?: Pick<NotificationsService, 'record' | 'recordMany'>,
    /** The referral ledger belongs to the referral module; estate only asks it to pay. */
    private readonly referrals?: Pick<ReferralService, 'awardForApprovedListing'>,
    /** Where photos and documents live, to remove them with a deleted listing. */
    private readonly files?: Pick<StorageService, 'remove'>,
    /** Who the owner has blocked, from the blocks module: they are not told of changes to a listing they saved. */
    private readonly blockedBy?: (ownerUserId: string) => Promise<string[]>,
    private readonly logger?: Pick<Logger, 'warn'>,
    /** Optional so existing tests construct the service unchanged; the app always passes it. */
    private readonly professionals?: Professionals,
    /** Drops cached public copies of a listing once it changes state; never throws. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}

  /**
   * A registered agent or builder may not post as the owner: "owner" skips the
   * review their listings wait for and shows them as no-broker. Returns the
   * cap on what they may hold.
   */
  private async capFor(userId: string, relationship: string | undefined): Promise<number> {
    const isProfessional = (await this.professionals?.isRegisteredProfessional(userId)) ?? false;
    if (isProfessional && relationship === 'owner') {
      throw new ForbiddenError(
        'PROFESSIONAL_CANNOT_POST_AS_OWNER',
        'Your account is registered as an agent or builder, so post this as an agent or builder. It is checked before it goes live.',
      );
    }
    return isProfessional ? PROFESSIONAL_LISTING_CAP : OWNER_LISTING_CAP;
  }

  /**
   * The poster deletes their listing permanently: the row and everything that
   * cascades from it, then its photos, video and documents in storage. Who
   * unlocked its contact, referral payouts and the audit log are other
   * people's records and stay.
   */
  async deleteOwned(listingId: string, userId: string): Promise<void> {
    const deleted = await this.repository.deleteOwned(listingId, userId);
    if (!deleted) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
    if (deleted === 'kept') {
      throw new ConflictError(
        'LISTING_KEPT_AFTER_TAKE_DOWN',
        'Our team took this listing down, so it stays on your account as the record. Nobody else can see it.',
      );
    }
    await this.forgetPublic?.(deleted.listingCode);
    // Queued with the rows, so one that fails here goes in the hourly sweep: never a reason to
    // tell the person their listing was not deleted when it was.
    const results = await Promise.allSettled(deleted.storageKeys.map((key) => this.files?.remove(key)));
    for (const result of results) {
      if (result.status === 'rejected') this.logger?.warn({ err: result.reason }, 'listing file not deleted; the sweep tries again');
    }
    await this.audit?.record({
      action: 'listing.deleted_by_poster',
      actorUserId: userId,
      detail: { files: deleted.storageKeys.length },
      subjectType: 'listing',
      subjectId: deleted.listingCode,
    });
  }

  /** Unlike the audit log, a missing payer must fail loudly: approving would quietly skip an agent's money. */
  private payReferral(listingId: string, referralCode: string | null, postedByUserId: string) {
    if (!this.referrals) throw new Error('EstateService was built without a referral payer');
    return this.referrals.awardForApprovedListing(listingId, referralCode, postedByUserId);
  }

  /** V7: stored as account phones are; never the poster's own number. Undefined stays "not sent", null clears. */
  private async secondaryPhoneOrRefuse(raw: string | null | undefined, userId: string): Promise<string | null | undefined> {
    if (raw == null) return raw;
    const phone = indianMobileOrRefuse(raw);
    if (phone === (await this.repository.findPosterPhone(userId))) {
      throw new BadRequestError('SECONDARY_PHONE_IS_YOURS', 'Give a different number from the one you sign in with');
    }
    return phone;
  }

  async submit(input: SubmitListingRequest, userId: string): Promise<Listing> {
    assertListingText(input);
    assertPriceLimits(input);
    const bedRent = pgRent(input);
    const reraNumber = normaliseRera(input.reraNumber);
    const videoUrl = input.videoUrl === undefined ? undefined : youTubeUrlOrThrow(input.videoUrl);
    assertVisitAvailability(input.visitAvailability);
    const secondaryPhone = await this.secondaryPhoneOrRefuse(input.secondaryPhone, userId);
    const listing = {
      ...input,
      reraNumber,
      videoUrl,
      secondaryPhone,
      ...(bedRent === undefined ? {} : { monthlyRentPaise: bedRent }),
    };
    assertCoherent(listing);
    assertRera(listing);
    assertKindDetails(listing, listing);
    assertWholePoint(listing.latitude, listing.longitude);
    const cap = await this.capFor(userId, listing.relationship);

    return toListing(
      await this.repository.create({ ...listing, postedByUserId: userId, status: goesLiveAs(listing.relationship) }, cap),
    );
  }

  /**
   * The form's first step, saved so the poster can carry on later or on
   * another device. The text the listing must end with is blank until a later
   * step fills it in; `publish` refuses it until then.
   */
  async startDraft(input: StartListingDraftRequest, userId: string): Promise<Listing> {
    assertListingText(input);
    pgRent(input, false);
    const cap = await this.capFor(userId, input.relationship);

    return toListing(
      await this.repository.create({
        ...input,
        title: '',
        localityPublic: '',
        city: input.city ?? '',
        state: input.state ?? '',
        postedByUserId: userId,
        status: 'draft',
      }, cap),
    );
  }

  /**
   * A finished draft becomes a listing. Each saved step was checked as it was
   * given; this checks the whole is complete, as submit would. Safe to ask
   * again: the answer to a publish that worked can be lost on a weak connection.
   */
  async publish(listingId: string, userId: string): Promise<Listing> {
    const draft = await this.mine(listingId, userId);
    if (draft.status !== 'draft') return this.publishedAlready(listingId, userId);

    const missing = (['title', 'localityPublic', 'city', 'state'] as const).filter((field) => !draft[field].trim());
    if (missing.length > 0) {
      throw new BadRequestError('DRAFT_INCOMPLETE', `Still to fill in: ${missing.join(', ')}`);
    }
    // Text saved before the rule existed is checked here too, as submit checks it.
    assertListingText(draft satisfies Record<ListingTextField, unknown>);
    // Numbers too: a draft saved before the limits did not meet them.
    assertPriceLimits({
      salePricePaise: numberOrNull(draft.salePricePaise),
      monthlyRentPaise: numberOrNull(draft.monthlyRentPaise),
      pgRoomOptions: draft.pgRoomOptions,
    });
    pgRent(draft);
    const shape = mergedShape(draft, {});
    assertCoherent(shape);
    assertRera(shape);
    // A draft started before the poster applied as an agent or builder.
    await this.capFor(userId, draft.relationship);

    const published = await this.repository.publishDraft(listingId, userId, goesLiveAs(draft.relationship));
    // No row: published or deleted between the read and the write.
    return published ? toListing(published) : this.publishedAlready(listingId, userId);
  }

  /** What a repeat of publish answers; any other state is refused. */
  private async publishedAlready(listingId: string, userId: string): Promise<Listing> {
    const row = await this.repository.findOwnedListing(listingId, userId);
    if (!row || !ALREADY_PUBLISHED.has(row.status)) {
      throw new ConflictError('LISTING_STATE', 'Only a draft can be published.');
    }
    return toListing(row);
  }

  /** The public marketplace browse. No session, no seller details. */
  async search(
    filters: Parameters<EstateRepository['searchPublished']>[0],
  ): Promise<ListingSearchResult> {
    const { rows, total } = await this.repository.searchPublished(filters);
    return { items: rows.map(toPublicListing), total };
  }

  /** What a buyer on this listing's page might look at next. */
  async similar(listingCode: string): Promise<SimilarListings> {
    const rows = await this.repository.findSimilarTo(listingCode);
    if (!rows) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
    return { items: rows.map(toPublicListing) };
  }

  /** A buyer's saved listings. */
  async shortlist(userId: string): Promise<Shortlist> {
    const [live, gone] = await Promise.all([
      this.repository.listShortlist(userId),
      this.repository.listShortlistStubs(userId),
    ]);
    return { items: live.map(toPublicListing), noLongerListed: gone.map(toUnavailable) };
  }

  /** Saving twice is fine; saving something that is not there is a 404. */
  async addToShortlist(userId: string, listingCode: string): Promise<void> {
    if (!(await this.repository.addToShortlist(userId, listingCode))) {
      throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
    }
  }

  async removeFromShortlist(userId: string, listingCode: string): Promise<void> {
    await this.repository.removeFromShortlist(userId, listingCode);
  }

  /** One published listing for the public detail page. */
  /** The poster's own listing as the post form and editor read it. Someone else's is "not found". */
  async findOwn(listingId: string, userId: string): Promise<OwnListing> {
    const row = await this.repository.findOwnedFull(listingId, userId);
    if (!row) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
    const { unitNoPrivate, exactAddressPrivate, noBrokerResponses, isExclusive, shownBy, secondaryPhone } = row;
    return {
      listing: toPublicListing(row),
      status: row.status,
      relationship: row.relationship,
      unitNoPrivate: unitNoPrivate ?? undefined,
      exactAddressPrivate: exactAddressPrivate ?? undefined,
      noBrokerResponses: noBrokerResponses ?? undefined,
      isExclusive: isExclusive ?? undefined,
      shownBy: (shownBy ?? undefined) as OwnListing['shownBy'],
      secondaryPhone: secondaryPhone ?? undefined,
    };
  }

  async findPublic(listingCode: string): Promise<PublicListing> {
    const row = await this.repository.findPublishedByCode(listingCode);
    if (!row) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
    const [photos, floorPlans, video, voiceOver] = await Promise.all([
      this.repository.listPhotos(row.id),
      this.repository.listPhotos(row.id, 'floor_plan'),
      this.repository.findVideo(row.id),
      this.repository.findVideo(row.id, 'voice_over'),
    ]);
    return {
      ...toPublicListing(row),
      photos,
      floorPlans,
      // Only a finished MP4 or WebM; anything else is left out rather than mislabelled.
      video:
        video && (video.contentType === 'video/mp4' || video.contentType === 'video/webm')
          ? { id: video.id, url: video.url, contentType: video.contentType }
          : null,
      voiceOver:
        voiceOver && VOICE_OVER_TYPES.has(voiceOver.contentType ?? '')
          ? { id: voiceOver.id, url: voiceOver.url, contentType: voiceOver.contentType as ListingVoiceOver['contentType'] }
          : null,
    };
  }

  /** Counts one public read. Never throws: a failed count must not fail anything. */
  async recordView(listingCode: string, viewerId: string | null): Promise<void> {
    try {
      await this.repository.recordView(listingCode, viewerId);
    } catch {
      // Deliberately dropped: a view count is best effort.
    }
  }

  /**
   * What the "no longer available" page may say about a paused or expired
   * listing. Every other status, and unknown codes, are the same 404 as everywhere else.
   */
  async findUnavailable(listingCode: string): Promise<UnavailableListing> {
    const row = await this.repository.findUnavailableStub(listingCode);
    if (!row) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');
    return toUnavailable(row);
  }

  /**
   * The poster's own correction.
   *
   * Refusing with 404 rather than 403 when the listing belongs to somebody
   * else: a 403 would confirm that a listing with that id exists.
   */
  async update(
    listingId: string,
    userId: string,
    patch: UpdateListingRequest,
  ): Promise<Listing> {
    const current = await this.mine(listingId, userId);
    // Only what this edit sends: what is already stored is not re-judged.
    assertListingText(patch);
    assertPriceLimits(patch);
    if (typeof patch.videoUrl === 'string') patch = { ...patch, videoUrl: youTubeUrlOrThrow(patch.videoUrl) };
    assertWholePoint(patch.latitude, patch.longitude);
    const bedRent = pgRent({
      purpose: current.purpose,
      propertyType: patch.propertyType ?? current.propertyType,
      pgFor: patch.pgFor === undefined ? current.pgFor : patch.pgFor,
      pgRoomOptions: patch.pgRoomOptions ?? current.pgRoomOptions,
    }, current.status !== 'draft');
    if (bedRent !== undefined) patch = { ...patch, monthlyRentPaise: bedRent };
    if (patch.reraNumber !== undefined) patch = { ...patch, reraNumber: normaliseRera(patch.reraNumber) };
    assertVisitAvailability(patch.visitAvailability);
    if (patch.secondaryPhone !== undefined) {
      patch = { ...patch, secondaryPhone: await this.secondaryPhoneOrRefuse(patch.secondaryPhone, userId) };
    }

    const shape = mergedShape(current, patch);
    assertCoherent(shape, current.status !== 'draft');
    // A draft may wait for the number until publish.
    const touchesRera = patch.possessionStatus !== undefined || patch.reraNumber !== undefined;
    if (current.status !== 'draft' && touchesRera) assertRera(shape);

    const kind = {
      purpose: current.purpose,
      propertyType: patch.propertyType ?? current.propertyType,
      occupancy: patch.occupancy ?? current.occupancy,
    };
    assertKindDetails(patch, kind);
    const retyped = kind.propertyType !== current.propertyType || kind.occupancy !== current.occupancy;
    const stale = retyped ? staleKindDetails(kind) : [];

    // Posted as the owner before the account applied as an agent or builder: its changes are checked like theirs.
    const reviewAsAgent =
      current.relationship === 'owner' && ((await this.professionals?.isRegisteredProfessional(userId)) ?? false);
    const updated = await this.repository.updateOwned(listingId, userId, patch, stale, reviewAsAgent);
    if (!updated) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');

    await this.forgetPublic?.(updated.listingCode);

    if (updated.status === 'published') {
      const fromPaise = droppedFrom(current, updated);
      if (fromPaise !== null) await this.tellSavers(updated, { kind: 'price_drop', fromPaise, toPaise: priceOf(updated)! });
    }
    return toListing(updated);
  }

  /**
   * Sold, rented, or back on the market.
   *
   * Marking a listing unavailable takes it out of search at once. Its own page
   * stays up and says so — see EstateRepository.findPublishedByCode.
   */
  async setAvailability(
    listingId: string,
    userId: string,
    body: SetListingAvailabilityRequest,
  ): Promise<Listing> {
    return body.isAvailable
      ? this.move(listingId, userId, 'unavailable', 'published', 'Only a sold or rented listing can be put back.')
      : this.move(listingId, userId, 'published', 'unavailable', 'Only a live listing can be marked sold or rented.', (row) =>
          this.tellSavers(row, { kind: 'unavailable' }),
        );
  }

  /** The owner's own pause: out of search until resumed, nothing else changed. */
  async setPaused(listingId: string, userId: string, body: SetListingPausedRequest): Promise<Listing> {
    return body.isPaused
      ? this.move(listingId, userId, 'published', 'paused', 'Only a live listing can be paused.')
      : this.move(listingId, userId, 'paused', 'published', 'Only a paused listing can be resumed.');
  }

  /**
   * "Keep it live" on a live listing, or "Renew" on an expired one: either way
   * it is live with a new 60 days. Paused, sold and hidden listings are refused.
   */
  async renew(listingId: string, userId: string): Promise<Listing> {
    // Someone else's listing is a 404, a taken-down or archived one a 400.
    await this.mine(listingId, userId);
    const refusal = 'Only a live or expired listing can be renewed.';
    // Either state, not the one just read: the daily job may expire it in
    // between. Any other state matches nothing and is refused below.
    const updated = await this.repository.moveStatus(listingId, userId, RENEWABLE, 'published');
    if (!updated) throw new ConflictError('LISTING_STATE', refusal);
    return toListing(updated);
  }

  /**
   * The daily job: reminds live listings on day 53 and expires them on day 60,
   * each in its own transaction with its notice. Every listing existing at
   * deploy falls due the same day, so it works in batches until none are
   * left. One that fails is logged by the caller and tried again tomorrow.
   */
  async expireStaleListings(now = new Date(), batch = 200) {
    const notifications = this.notifications;
    const failures: { id: string; error: unknown }[] = [];
    let reminded = 0;
    let expired = 0;
    let after: string | null = null;

    for (;;) {
      const due = await this.repository.dueForExpiry(now, batch, after);
      if (due.length === 0) break;
      for (const { id, listingCode, step } of due) {
        try {
          const done = await this.repository.takeExpiryStep(
            id,
            step,
            now,
            notifications &&
              (async (tx, listing) => {
                const notice = { ...listing, userId: listing.postedByUserId };
                await notifications.record(tx, step === 'remind' ? listingExpiring(notice) : listingExpired(notice));
              }),
          );
          if (done && step === 'remind') reminded += 1;
          if (done && step === 'expire') {
            expired += 1;
            await this.forgetPublic?.(listingCode);
          }
        } catch (error) {
          failures.push({ id: listingCode, error });
        }
      }
      after = due[due.length - 1]!.id;
    }

    return { reminded, expired, failures };
  }

  /**
   * The only status changes an owner makes themselves. A listing in any other
   * state, such as one hidden while our team checks reports about it, is
   * refused rather than quietly published.
   */
  private async move(
    listingId: string,
    userId: string,
    from: ListingStatus,
    to: ListingStatus,
    refusal: string,
    after?: (row: NonNullable<Awaited<ReturnType<Repository['moveStatus']>>>) => Promise<void>,
  ) {
    const listing = await this.mine(listingId, userId);
    if (listing.status !== from) throw new ConflictError('LISTING_STATE', refusal);

    const updated = await this.repository.moveStatus(listingId, userId, from, to);
    // Changed between the read and the write: the same answer, as the state no longer fits.
    if (!updated) throw new ConflictError('LISTING_STATE', refusal);

    await this.forgetPublic?.(updated.listingCode);
    await after?.(updated);
    return toListing(updated);
  }

  /**
   * Tells everyone who saved the listing, in one set-based write. It runs after
   * the owner's change has committed and never fails it: a failure is logged
   * and the owner's save stands.
   */
  private async tellSavers(
    row: { id: string; listingCode: string; title: string; purpose: string; postedByUserId: string },
    change: { kind: 'unavailable' } | { kind: 'price_drop'; fromPaise: number; toPaise: number },
  ): Promise<void> {
    const notifications = this.notifications;
    if (!notifications) return;
    try {
      const blocked = (await this.blockedBy?.(row.postedByUserId)) ?? [];
      await this.repository.notifySavers(row.id, row.postedByUserId, blocked, change.kind, (tx, userIds) =>
        notifications.recordMany(
          tx,
          userIds.map((userId) => {
            const notice = { userId, listingCode: row.listingCode, title: row.title, purpose: row.purpose };
            return change.kind === 'unavailable'
              ? savedListingUnavailable(notice)
              : savedListingPriceDrop({ ...notice, fromPaise: change.fromPaise, toPaise: change.toPaise });
          }),
        ),
      );
    } catch (error) {
      this.logger?.warn({ err: error, listingCode: row.listingCode }, 'saved-listing alert not sent');
    }
  }

  /** The caller's own listing, if it is theirs and still open to changes. */
  private async mine(listingId: string, userId: string) {
    const listing = await this.repository.findOwned(listingId, userId);

    if (!listing) throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing');

    if (LOCKED_STATUSES.has(listing.status)) {
      throw new BadRequestError(
        'LISTING_CLOSED',
        listing.status === 'rejected'
          ? 'This listing was taken down. Post it again once the reason is fixed.'
          : 'This listing is archived.',
      );
    }

    return listing;
  }

  /** Every listing the owner has, for paging their list. */
  countMine(userId: string): Promise<number> {
    return this.repository.countForUser(userId);
  }

  async listMine(userId: string, page: { limit: number; offset: number } = { limit: 100, offset: 0 }): Promise<Listing[]> {
    return (await this.repository.listForUser(userId, page.limit, page.offset)).map((row) => ({
      ...toListing(row),
      coverImageUrl: row.coverImageUrl,
      viewCount: row.viewCount,
      completeness: {
        photoCount: row.photoCount,
        descriptionLength: row.descriptionLength,
        hasArea: row.hasArea,
        hasBedrooms: row.hasBedrooms,
        hasDeposit: row.hasDeposit,
        hasAvailableFrom: row.hasAvailableFrom,
        hasPossession: row.hasPossession,
      },
    }));
  }

  /**
   * For contact reveals: a published listing's title and owner. Never the
   * poster's account phone; the listing's own second number and agent
   * preference for the reveal rules.
   */
  async findContactSubject(listingCode: string) {
    return this.repository.findContactSubject(listingCode);
  }

  /** For contact reveals: which listings' leads belong to this user. */
  async listCodesPostedBy(userId: string): Promise<string[]> {
    return this.repository.listCodesPostedBy(userId);
  }

  /** For blocks: what others can see, in lists or in Saved, from the people someone blocked. */
  async listLiveCodesOf(userIds: string[], limit: number): Promise<string[]> {
    return this.repository.listLiveCodesOf(userIds, limit);
  }

  /**
   * Listings awaiting review, hidden ones first, with what the moderator is about
   * to approve: the text, the photos and the video.
   */
  async moderationQueue(): Promise<ModerationQueueItem[]> {
    const rows = await this.repository.listAwaitingReview();
    const media = await this.repository.listMediaFor(rows.map((row) => row.id));

    return rows.map((row) => {
      return {
        ...toListing(row),
        description: row.description,
        videoUrl: row.videoUrl,
        ...reviewMedia(media.filter((item) => item.listingId === row.id)),
        // Every public text field, as publishing checks them; PROP-2026-000001 is not flagged.
        hasContactDetails: contactProblem(row satisfies Record<ListingTextField, unknown>) !== null,
        // Private to the poster; an admin sees them to review.
        isExclusive: row.isExclusive ?? undefined,
        shownBy: (row.shownBy ?? undefined) as ModerationQueueItem['shownBy'],
        secondaryPhone: row.secondaryPhone ?? undefined,
        unitNumber: row.unitNoPrivate ?? undefined,
        exactAddress: row.exactAddressPrivate ?? undefined,
        // The post form's fields as the public page reads them, nested so no
        // public serializer can pick up the private ones beside it.
        details: toPublicListing(row),
      };
    });
  }

  /**
   * Takes down any listing the public can reach, or could again, for a
   * complaint that arrived outside the app. The owner is told why; a referral
   * award already paid stays paid.
   */
  async takeDown(
    listingId: string,
    body: TakeDownListingRequest,
    adminUserId: string,
  ): Promise<Listing> {
    const reason = body.reason.trim();
    if (!reason) {
      throw new BadRequestError(
        'FEEDBACK_REQUIRED',
        'Taking a listing down needs a customer-safe explanation',
      );
    }

    const notifications = this.notifications;
    const result = await this.repository.takeDown(
      listingId,
      adminUserId,
      reason,
      notifications &&
        (async (tx, listing) => {
          await notifications.record(tx, listingTakenDown(listing));
        }),
    );
    if (!result) {
      throw new NotFoundError(
        'LISTING_NOT_LIVE',
        'No live, paused, hidden or expired listing with that id. It may already be down.',
      );
    }
    await this.forgetPublic?.(result.listing.listingCode);

    // The previous status is what an undo would restore.
    await this.audit?.record({
      action: 'listing.taken_down_by_admin',
      actorUserId: adminUserId,
      detail: {
        listingCode: result.listing.listingCode,
        previousStatus: result.previousStatus,
        reportsClosed: result.reportsClosed,
        reviewerFeedback: reason,
      },
      subjectType: 'listing',
      subjectId: result.listing.listingCode,
    });

    return toListing(result.listing);
  }

  /**
   * Takes one photo, floor plan, video or voice-over off a listing, whatever
   * its status. Media goes live at once (no "hidden until approved"); this is
   * the check after. The poster still sees a removed photo, marked with the
   * reason, and is told; a removed video or voice-over is replaced by the
   * next one they upload.
   */
  async removePhoto(
    listingId: string,
    photoId: string,
    body: RemoveListingPhotoRequest,
    adminUserId: string,
  ): Promise<void> {
    const reason = body.reason.trim();
    if (reason.length < 3 || reason.length > 300) {
      throw new BadRequestError('FEEDBACK_REQUIRED', 'Give the poster a reason of 3 to 300 characters.');
    }

    const notifications = this.notifications;
    const result = await this.repository.removePhotoByAdmin(
      listingId,
      photoId,
      adminUserId,
      reason,
      notifications &&
        (async (tx, listing) => {
          await notifications.record(tx, listingPhotoRemoved({ ...listing, reason }));
        }),
    );
    if (result === 'missing') throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo on this listing.');
    if (result === 'already') throw new ConflictError('PHOTO_ALREADY_REMOVED', 'This photo was already removed.');
    await this.forgetPublic?.(result.listingCode);

    await this.audit?.record({
      action: 'listing.photo_removed_by_admin',
      actorUserId: adminUserId,
      detail: { listingCode: result.listingCode, photoId, kind: result.kind, reason },
      subjectType: 'listing',
      subjectId: result.listingCode,
    });
  }

  /**
   * Reviews a listing that is already live.
   *
   * Keeping it pays the referring agent; taking it down pays nobody. The award
   * deliberately does not fire when the listing is posted, because posting is
   * something an agent can cause at will — a payout on submission is a payout
   * for junk. Review is the cheapest checkpoint that cannot be farmed.
   *
   * A refused award never changes the listing's fate: it stays up, and the
   * reason is reported so an admin can see why nobody was paid.
   */
  async moderate(
    listingId: string,
    body: ModerateListingRequest,
    adminUserId: string,
  ): Promise<ModerationResult> {
    if (body.decision === 'reject' && !body.reviewerFeedback?.trim()) {
      throw new BadRequestError(
        'FEEDBACK_REQUIRED',
        'Taking a listing down needs a customer-safe explanation',
      );
    }

    const pending = await this.repository.findAwaitingReview(listingId);

    if (!pending) {
      throw new NotFoundError(
        'LISTING_NOT_PENDING',
        'No listing awaiting review with that id',
      );
    }

    const outcome = body.decision === 'approve' ? 'published' : 'rejected';
    const notifications = this.notifications;
    const updated = await this.repository.setModerationResult(
      listingId,
      outcome,
      adminUserId,
      body.reviewerFeedback,
      notifications &&
        (async (tx, reviewed) => {
          // A listing buyers could already see was taken down, not "not approved".
          await notifications.record(
            tx,
            outcome === 'rejected' && pending.status === 'published'
              ? listingTakenDown({
                  postedByUserId: reviewed.postedByUserId,
                  title: reviewed.title,
                  reviewerFeedback: reviewed.reviewerFeedback ?? '',
                })
              : listingReviewed(outcome, reviewed),
          );
        }),
    );

    if (!updated) {
      // Reviewed by someone else, hidden by reports, or paused or sold by its
      // owner since it was read: nothing to decide on any more.
      throw new NotFoundError(
        'LISTING_NOT_PENDING',
        'That listing is no longer waiting for review. Refresh the queue.',
      );
    }
    await this.forgetPublic?.(updated.listingCode);

    const award =
      body.decision === 'approve'
        ? await this.payReferral(
            listingId,
            pending.referralCode,
            pending.postedByUserId,
          )
        : ({ paid: false as const, reason: undefined });

    // Recorded with the award outcome, because that is the money part: keeping
    // a listing can pay an agent ₹400, and "who approved this" is the first
    // question asked when one is disputed.
    await this.audit?.record({
      action: `listing.${body.decision === 'approve' ? 'kept' : 'taken_down'}`,
      actorUserId: adminUserId,
      detail: {
        listingCode: updated.listingCode,
        referralCode: updated.referralCode,
        award,
        reviewerFeedback: body.reviewerFeedback,
      },
      subjectType: 'listing',
      subjectId: updated.listingCode,
    });

    return {
      listing: toListing(updated),
      // `reason` is omitted rather than nulled when paid: the contract makes it
      // optional, and a present-but-null reason reads like a missing answer.
      award: award.paid
        ? { paid: true, points: award.points, agentCode: award.agentCode }
        : { paid: false, points: null, agentCode: null, ...(award.reason ? { reason: award.reason } : {}) },
    };
  }
}
