import { LISTING_TEXT_FIELDS, listingFieldProblem, type ListingTextField } from '@buybuild/contracts/contact-details';
import { MAX_RENT_PAISE, MAX_SALE_PRICE_PAISE, areaProblem } from '@buybuild/contracts/listing-rules';
import type { OwnedListing, StartListingDraftRequest, UpdateListingRequest } from '@buybuild/contracts/types';
import { toListingRequest } from './listing-request.ts';
import {
  CATEGORIES,
  EMPTY_DRAFT,
  newPgRoom,
  relationshipOf,
  toFields,
  type OwnerListingDraft,
  type PgRoomDraft,
} from './post-property.ts';
import { OTHER_ROOM_OPTIONS, OVERLOOKING_OPTIONS, legacyAmenityAnswers } from './amenities.ts';
import { bighaDefault, fromSqft } from './land-units.ts';
import { branchesFromListing } from './post-branches.ts';
import { ROOM_FACILITY_OPTIONS, livingFromListing } from './post-living.ts';
import { someOf } from './post-options.ts';
import { clearedReview, reviewFromListing } from './post-review.ts';
import type { OpenSides } from './post-options.ts';

/**
 * The post form's server draft (onboarding PR 2b): what starts it, what each
 * step saves, and how a saved draft becomes the form again on any device.
 * `fromOwnedListing(toDraftPatch(x))` must give back what was sent; the
 * round-trip test holds every later field to that.
 */

/** What the server sets when a draft starts and never takes in an edit. */
const FIXED_ON_DRAFT = new Set(['purpose', 'relationship', 'referralCode']);

/** Purpose and relationship, which a server draft keeps for life. */
export function draftKey(draft: OwnerListingDraft): string {
  return `${draft.purpose}|${relationshipOf(draft)}`;
}

export function startRequest(draft: OwnerListingDraft): StartListingDraftRequest {
  // Owners are never asked for one; a code typed before switching role is not sent.
  const referralCode = draft.role === 'owner' ? '' : draft.referralCode.trim().toUpperCase();
  return {
    purpose: draft.purpose,
    propertyType: draft.propertyType as StartListingDraftRequest['propertyType'],
    relationship: relationshipOf(draft) || 'owner',
    city: draft.city.trim() || undefined,
    state: draft.state.trim() || undefined,
    ...(referralCode ? { referralCode } : {}),
  };
}

/** Free-text fields the server clears when sent empty. */
const CLEARED_BY_EMPTY_TEXT = new Set<
  'subLocality' | 'landmark' | 'towerName' | 'projectName' | 'directions' | 'unitNoPrivate' | 'exactAddressPrivate'
>([
  'subLocality',
  'landmark',
  'towerName',
  'projectName',
  'directions',
  'unitNoPrivate',
  'exactAddressPrivate',
]);
/**
 * Everything said so far, as an edit the server accepts mid-way: no purpose,
 * relationship or referral code (fixed when the draft started), and nothing
 * the contract would refuse for being too short yet.
 */
export function toDraftPatch(draft: OwnerListingDraft): UpdateListingRequest {
  const patch = Object.fromEntries(
    Object.entries(toListingRequest(toFields(draft))).filter(([key]) => !FIXED_ON_DRAFT.has(key)),
  ) as UpdateListingRequest;
  if ((patch.title ?? '').length < 3) delete patch.title;
  // Left or rubbed empty is sent as empty: a field left out keeps what the draft had.
  for (const key of CLEARED_BY_EMPTY_TEXT) patch[key] ??= '';
  // Sent only while the sale is under construction and the field has a number.
  // Otherwise clear it: a number typed before switching to "Ready to move", or
  // since rubbed out, must not stay on the server draft and be published.
  if (draft.purpose === 'sale' && patch.reraNumber === undefined) patch.reraNumber = null;
  for (const key of ['localityPublic', 'city', 'state', 'pincode', 'description'] as const) {
    if (!patch[key]) delete patch[key];
  }
  // A link rubbed out is cleared on the server, like the RERA number; one not
  // yet a YouTube link is left alone until the photos step says so.
  if (draft.videoUrl.trim() === '') patch.videoUrl = null;
  // A room whose rent is not typed yet is not a room the server can price.
  if (patch.pgRoomOptions) {
    const priced = patch.pgRoomOptions.filter((room) => room.rentPaise > 0);
    if (priced.length > 0) patch.pgRoomOptions = priced;
    else delete patch.pgRoomOptions;
  }
  return clearedReview(draft, patch);
}

/** The title and description the server holds, as last sent or loaded. */
export interface SentText {
  title?: string;
  description?: string;
}

/**
 * What one step's save sends: the draft's patch, less a title or description
 * that is unchanged from what the server holds (so an old one the server would
 * refuse today does not block every step), and less any answer it would
 * refuse, which that field's own step asks to be fixed.
 * An emptied description is sent as empty, so an old one can be cleared.
 */
export function savePatch(draft: OwnerListingDraft, sent: SentText): UpdateListingRequest {
  return withoutRefusedAnswers(stepPatch(draft, sent));
}

/**
 * savePatch with refused text still in it: what an edit compares with the
 * server's copy, so text left alone is not mistaken for text rubbed out.
 */
export function stepPatch(draft: OwnerListingDraft, sent: SentText): UpdateListingRequest {
  const patch = toDraftPatch(draft);
  if (patch.title !== undefined && patch.title === sent.title) delete patch.title;
  const description = draft.description.trim();
  if (description === (sent.description ?? '')) delete patch.description;
  else patch.description = description;
  return patch;
}

/**
 * The patch less any answer the server would refuse: contact details, an emoji in the area,
 * a price over the limit. That field's own step says why, so it must not fail every other save.
 */
export function withoutRefusedAnswers(patch: UpdateListingRequest): UpdateListingRequest {
  const kept = { ...patch };
  for (const field of Object.keys(LISTING_TEXT_FIELDS) as ListingTextField[]) {
    if (listingFieldProblem(field, kept[field])) delete kept[field];
  }
  if (areaProblem(kept.localityPublic ?? '')) delete kept.localityPublic;
  if ((kept.monthlyRentPaise ?? 0) > MAX_RENT_PAISE) delete kept.monthlyRentPaise;
  if ((kept.salePricePaise ?? 0) > MAX_SALE_PRICE_PAISE) delete kept.salePricePaise;
  if (kept.pgRoomOptions?.some((room) => room.rentPaise > MAX_RENT_PAISE)) delete kept.pgRoomOptions;
  return kept;
}

/** Fields the contract lets be sent as null to clear them. */
const CLEARED_BY_NULL = new Set([
  'videoUrl',
  'latitude',
  'longitude',
  'reraNumber',
  'visitAvailability',
  'shownBy',
  'secondaryPhone',
  'legalDocs',
  'reraApproved',
]);

/**
 * The fields of `after` that differ from `before`: what editing a posted
 * listing sends, so an edit never rewrites what the owner left alone. A field
 * the owner emptied (present before, gone now) is sent as the server's way of
 * clearing it: null, empty text or an empty list. A PG's rooms are never
 * cleared (a live PG must keep its priced rooms), and a number or choice the
 * contract cannot clear is left as it was.
 */
export function changedFields(before: UpdateListingRequest, after: UpdateListingRequest): UpdateListingRequest {
  const was = before as Record<string, unknown>;
  const now = after as Record<string, unknown>;
  const changed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(now)) {
    if (JSON.stringify(value) !== JSON.stringify(was[key])) changed[key] = value;
  }
  for (const [key, old] of Object.entries(was)) {
    if (key in now && now[key] !== undefined) continue;
    if (old === undefined || old === null || key === 'pgRoomOptions') continue;
    if (CLEARED_BY_NULL.has(key)) changed[key] = null;
    else if ((CLEARED_BY_EMPTY_TEXT as Set<string>).has(key) && old !== '') changed[key] = '';
    else if (Array.isArray(old) && old.length > 0) changed[key] = [];
  }
  return changed as UpdateListingRequest;
}

const rupees = (paise: number | null | undefined) => (paise == null ? '' : String(paise / 100));
const text = (value: number | null | undefined) => (value == null ? '' : String(value));
const yesNo = (value: boolean | null | undefined) => (value == null ? '' : value ? 'yes' : 'no');

/** A saved draft as the form holds it. The confirmation box is always ticked again. */
export function fromOwnedListing(owned: OwnedListing): OwnerListingDraft {
  const l = owned.listing;
  const category = CATEGORIES.find((option) => option.types.some((type) => type.value === l.propertyType));
  const isPlot = category?.id === 'plot';
  // Areas come back in the unit they were typed in. A bigha's size is the
  // state's usual one; where the state has none, they come back in sq ft.
  const bigha = l.areaUnit === 'bigha' ? bighaDefault(l.state) : undefined;
  const areaUnit = l.areaUnit === 'bigha' && bigha === undefined ? 'sqft' : (l.areaUnit ?? 'sqft');
  const area = (sqft: number | null | undefined) => fromSqft(sqft, areaUnit, bigha);
  const relationship = owned.relationship;
  const role = relationship === 'owner' ? 'owner' : relationship === 'developer_rep' ? 'builder' : 'agent';
  const draft: OwnerListingDraft = {
    ...EMPTY_DRAFT,
    ...branchesFromListing(l),
    ...livingFromListing(l),
    serverId: l.id,
    role,
    agentMandate: role === 'agent' ? (relationship as OwnerListingDraft['agentMandate']) : '',
    purpose: l.purpose,
    category: category?.id ?? 'residential',
    propertyType: category ? l.propertyType : '',
    transactionType: l.transactionType ?? '',
    occupancy: l.occupancy ?? '',
    pincode: l.pincode ?? '',
    city: l.city,
    state: l.state,
    locality: l.localityPublic,
    subLocality: l.subLocality ?? '',
    projectName: l.projectName ?? '',
    towerName: l.towerName ?? '',
    landmark: l.landmark ?? '',
    directions: l.directions ?? '',
    unitNoPrivate: owned.unitNoPrivate ?? '',
    exactAddressPrivate: owned.exactAddressPrivate ?? '',
    latitude: text(l.latitude),
    longitude: text(l.longitude),
    price: rupees(l.purpose === 'sale' ? l.salePricePaise : l.monthlyRentPaise),
    bedrooms: text(l.bedrooms),
    bathrooms: text(l.bathrooms),
    area: area(isPlot ? l.plotAreaSqft : l.builtUpAreaSqft),
    superBuiltUpArea: area(l.superBuiltUpAreaSqft),
    carpetArea: area(l.carpetAreaSqft),
    areaUnit,
    bighaSqft: bigha === undefined ? '' : String(bigha),
    furnishing: l.furnishing ?? '',
    parking: (l.parking ?? '') as OwnerListingDraft['parking'],
    availableFrom: l.availableFrom ?? '',
    deposit: rupees(l.securityDepositPaise),
    maintenance: l.maintenancePaise === 0 ? '' : rupees(l.maintenancePaise),
    maintenanceIncluded: l.maintenancePaise === 0 ? 'none' : yesNo(l.isMaintenanceIncluded),
    possession: l.possessionStatus ?? '',
    reraNumber: l.reraNumber ?? '',
    ownershipType: l.ownershipType ?? '',
    floor: text(l.propertyFloor),
    totalFloors: text(l.totalFloors),
    facing: (l.facing ?? '') as OwnerListingDraft['facing'],
    ageYears: text(l.propertyAgeYears),
    balconies: text(l.balconies),
    amenities: l.amenities ?? [],
    otherRooms: someOf(OTHER_ROOM_OPTIONS, l.otherRooms),
    overlooking: someOf(OVERLOOKING_OPTIONS, l.overlooking),
    furnishingItems: l.furnishingItems ?? {},
    tenants: l.preferredTenants ?? [],
    nonVeg: yesNo(l.nonVegAllowed),
    pets: yesNo(l.petsAllowed),
    waterSupply: (l.waterSupply ?? '') as OwnerListingDraft['waterSupply'],
    gatedSecurity: yesNo(l.hasGatedSecurity),
    lockInMonths: text(l.lockInMonths),
    noticeMonths: text(l.noticeMonths),
    title: l.title,
    description: l.description ?? '',
    videoUrl: l.videoUrl ?? '',
    isNegotiable: l.isPriceNegotiable === true,
    propertySubtype: l.propertySubtype ?? '',
    locatedIn: l.locatedIn ?? '',
    isAllInclusive: l.isAllInclusivePrice === true,
    isTaxExcluded: l.isTaxExcluded === true,
    bookingAmount: rupees(l.bookingAmountPaise),
    annualDues: rupees(l.annualDuesPaise),
    pgFor: l.pgFor ?? '',
    pgSuitableFor: l.pgSuitableFor ?? [],
    meals: l.meals ?? [],
    gateClosesAt: l.gateClosesAt ?? '',
    guests: yesNo(l.guestsAllowed),
    pgName: l.pgName ?? '',
    pgRooms: (l.pgRoomOptions ?? []).map(
      (room): PgRoomDraft => ({
        ...newPgRoom(String(Math.min(room.sharing, 4)) as PgRoomDraft['sharing']),
        rent: rupees(room.rentPaise),
        // Another client may have said bath or AC only in facilities; keep it as the room's kind.
        hasAttachedBath: room.hasAttachedBath === true || (room.facilities ?? []).includes('attached_bathroom'),
        hasAc: room.hasAc === true || (room.facilities ?? []).includes('ac'),
        beds: text(room.bedsAvailable),
        totalBeds: text(room.totalBeds),
        // Bath and AC come back as the room's kind, not as facilities.
        facilities: someOf(ROOM_FACILITY_OPTIONS, room.facilities),
      }),
    ),
    bedroomSizes: (l.bedroomSizes ?? []).map((size) => ({ length: String(size.lengthFt), breadth: String(size.breadthFt) })),
    kitchenType: l.kitchenType ?? '',
    flooring: l.flooring ?? [],
    coveredParking: text(l.coveredParking),
    openParking: text(l.openParking),
    openSides: l.openSides == null ? '' : (String(l.openSides) as OpenSides),
    roadWidth: text(l.roadWidthFt),
    roadWidthUnit: 'ft',
    currentCondition: l.currentCondition ?? '',
    isUnderLoan: yesNo(l.isUnderLoan),
    hasSimilarUnits: l.hasSimilarUnits === true,
    priceDisplay: l.priceDisplay ?? '',
    priceIncludes: l.priceIncludes ?? [],
    expectedRental: rupees(l.expectedRentalPaise),
    membershipCharge: rupees(l.membershipChargePaise),
    maintenancePeriod: l.maintenancePeriod ?? '',
    parkingCharges: l.parkingCharges ?? '',
    paintingCharges: l.paintingCharges ?? '',
    utilitiesIncluded: l.utilitiesIncluded ?? [],
    rentOffers: l.rentOffers ?? [],
    rentMode: l.rentMode ?? '',
    brokerage: l.brokerageBp == null ? '' : String(l.brokerageBp / 100),
    // Kept beside the listing, not on it: the public never sees it.
    noBrokerResponses: owned.noBrokerResponses === true,
    isOwner: false,
    // Visits, papers and the owner's choices; the private ones come from beside the listing.
    ...reviewFromListing(owned),
  };
  // After the PG and branch answers are in: an old tick fills only a question left blank.
  return { ...draft, ...legacyAmenityAnswers(draft), serverKey: draftKey(draft) };
}
