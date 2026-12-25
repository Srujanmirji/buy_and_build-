import { amenityGroups, amenityQuestions, propertyKind } from '@buybuild/utils/listing-form/amenities';
import { takesFloorPlans } from '@buybuild/utils/listing-form/photo-tags';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { isAgentOrBuilder, pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { livingAsks } from '@buybuild/utils/listing-form/post-living';
import { SUBTYPE_OPTIONS, asksOccupancy, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { asksKhata, asksPapers, asksReraApproval, asksShowing } from '@buybuild/utils/listing-form/post-review';
import { asksCarSpaces, asksMembership, conditionOptions, hasParking } from '@buybuild/utils/listing-form/post-terms';
import type { DraftStep } from './draftFlow.ts';

/**
 * What each step asks of each kind of property, in the order it is asked.
 * Every "is it asked" question is the shared form's own; this only lines them up.
 */

export type StepField = keyof OwnerListingDraft | 'photos' | 'floorPlans' | 'video' | 'documents';

export type PostKind = 'home' | 'flatmate' | 'pg' | 'plot' | 'shop' | 'office' | 'commercial';

export function postKind(draft: OwnerListingDraft): PostKind {
  if (draft.propertyType === 'pg') return 'pg';
  if (draft.category === 'plot') return 'plot';
  if (draft.category === 'commercial') {
    const ask = branchAsks(draft);
    return ask.shop ? 'shop' : ask.office ? 'office' : 'commercial';
  }
  return livingAsks(draft).flatmates ? 'flatmate' : 'home';
}

const when = <T extends StepField>(isAsked: boolean, ...fields: T[]): T[] => (isAsked ? fields : []);

function basicsFields(draft: OwnerListingDraft): StepField[] {
  return [
    'category',
    ...when(draft.propertyType !== 'pg', 'propertyType'),
    ...when(Boolean(SUBTYPE_OPTIONS[draft.propertyType]), 'propertySubtype'),
    ...when(draft.propertyType === 'commercial_shop', 'locatedIn'),
    'purpose',
    'role',
    ...when(draft.role === 'agent', 'agentMandate'),
    ...when(draft.purpose === 'sale', 'transactionType'),
    ...when(asksOccupancy(draft), 'occupancy'),
  ];
}

const PG_DETAILS: StepField[] = [
  'pgFor',
  'pgName',
  'pgRooms',
  'pgTotalBeds',
  'pgSuitableFor',
  'meals',
  'weekendMeals',
  'deposit',
  'furnishing',
  'parking',
  'commonAreas',
  'pgServices',
  'pgManagedBy',
  'isManagerOnSite',
];

function commercialProfile(draft: OwnerListingDraft): StepField[] {
  const ask = branchAsks(draft);
  return [
    'buildingType',
    ...when(ask.zone, 'zoneType'),
    ...when(ask.office, 'locationHub', 'seatsMin', 'seatsMax', 'cabins', 'meetingRooms'),
    ...when(ask.pantry, 'pantry'),
    'privateWashrooms',
    'sharedWashrooms',
    'passengerLifts',
    'serviceLifts',
    'staircases',
    ...when(ask.shop, 'entranceWidthFt', 'locatedNear', 'isCornerProperty', 'isMainRoadFacing'),
    ...when(ask.ceiling, 'ceilingHeightFt'),
    'idealFor',
    ...when(ask.currentBusiness, 'currentBusiness'),
    ...when(ask.office, 'willModifyInteriors', 'hasFireNoc', 'hasOccupancyCertificate'),
  ];
}

function detailsFields(draft: OwnerListingDraft): StepField[] {
  const kind = postKind(draft);
  if (kind === 'pg') return PG_DETAILS.filter((field) => field !== 'weekendMeals' || livingAsks(draft).weekendMeals);
  const isHome = draft.category === 'residential';
  const isPlot = kind === 'plot';
  const isSale = draft.purpose === 'sale';
  const ask = branchAsks(draft);
  return [
    ...when(kind === 'flatmate', 'flatmateRoomType', 'flatmateRoomFeatures'),
    'area',
    'areaUnit',
    ...when(draft.areaUnit === 'bigha', 'bighaSqft'),
    ...when(isHome, 'bedrooms', 'bathrooms', 'balconies'),
    ...when(isPlot, 'plotLength', 'plotBreadth'),
    ...when(ask.floorsAllowed, 'floorsAllowed'),
    ...when(isPlot, 'hasConstruction'),
    ...when(isPlot && draft.hasConstruction === 'yes', 'constructionTypes'),
    ...when(isPlot, 'electricityConnection', 'sewage'),
    ...(draft.category === 'commercial' ? commercialProfile(draft) : []),
    ...when(!isPlot, 'furnishing'),
    ...when(!isPlot && (draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished'), 'furnishingItems'),
    ...when(isSale, 'possession'),
    ...when(isSale && draft.possession === 'under_construction', 'reraNumber'),
    ...when(isHome, 'kitchenType'),
    ...when(!isPlot, 'flooring', 'parking'),
    ...when(!isPlot && asksCarSpaces(draft), 'coveredParking', 'openParking'),
    ...when(isSale, 'ownershipType', 'isUnderLoan'),
    'availableFrom',
    ...when(conditionOptions(draft).length > 0, 'currentCondition'),
    ...when(!isPlot, 'carpetArea', 'superBuiltUpArea', 'floor', 'totalFloors', 'roadWidth', 'roadWidthUnit'),
    ...when(isHome, 'openSides', 'bedroomSizes'),
    'hasSimilarUnits',
  ];
}

function pricingFields(draft: OwnerListingDraft): StepField[] {
  const brokerage = when(isAgentOrBuilder(draft), 'brokerage');
  const living = livingAsks(draft);
  if (living.pg) {
    return [
      'pgRentIncludes',
      ...when(living.food, 'foodCharges'),
      ...when(living.foodAmount, 'foodCharge'),
      'moveInCharge',
      ...when(living.electricityCharge, 'electricityCharge'),
      ...brokerage,
    ];
  }
  const isSale = draft.purpose === 'sale';
  const ask = branchAsks(draft);
  return [
    'price',
    ...when(isSale, 'priceDisplay', 'priceIncludes'),
    ...when(!isSale, 'isNegotiable'),
    'isAllInclusive',
    'isTaxExcluded',
    ...when(isSale, 'bookingAmount'),
    ...when(!isSale, 'deposit'),
    ...when(amenityQuestions(draft.propertyType, draft.purpose).maintenance, 'maintenanceIncluded'),
    ...when(pricingChoices(draft).asksMaintenanceAmount, 'maintenance', 'maintenancePeriod'),
    ...when(asksMembership(draft), 'membershipCharge'),
    ...when(isSale, 'annualDues', 'expectedRental'),
    ...when(ask.preLease, 'isPreLeased', 'currentLeaseRent', 'leaseYearsRemaining'),
    ...when(ask.roi, 'expectedRoi'),
    ...brokerage,
    ...when(ask.commercialRent, 'isDepositNegotiable', 'leaseDuration', 'rentEscalation', 'isDgUpsIncluded'),
    ...when(!isSale && draft.category === 'residential', 'rentMode'),
    ...when(!isSale && hasParking(draft), 'parkingCharges'),
    ...when(!isSale, 'paintingCharges', 'utilitiesIncluded', 'rentOffers'),
  ];
}

/** Whether step 6 has the owner's rules under its amenities: a rental and a PG do, a sale does not. */
export function hasRules(draft: Pick<OwnerListingDraft, 'propertyType' | 'purpose'>): boolean {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  return ask.homeRules || ask.nonVeg || ask.lockIn || ask.notice || ask.pgRules;
}

function amenityFields(draft: OwnerListingDraft): StepField[] {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const living = livingAsks(draft);
  return [
    ...when(amenityGroups(draft.propertyType).length > 0, 'amenities'),
    ...when(ask.powerBackup, 'noPowerBackup'),
    ...when(ask.facing, 'facing'),
    ...when(ask.age, 'ageYears'),
    ...when(ask.water, 'waterSupply'),
    ...when(ask.gated, 'gatedSecurity'),
    ...when(ask.otherRooms, 'otherRooms'),
    ...when(ask.overlooking, 'overlooking'),
    ...when(ask.pgRules, 'gateClosesAt', 'guests'),
    ...when(ask.homeRules && !living.flatmates, 'tenants'),
    ...when(ask.nonVeg, 'nonVeg'),
    ...when(ask.homeRules, 'pets'),
    ...when(living.houseRules, 'allowedInHouse'),
    ...when(living.pg, 'pgNoticeDays', 'pgLockInDays'),
    ...when(ask.lockIn && !living.pg, 'lockInMonths'),
    ...when(ask.notice && !living.pg, 'noticeMonths'),
    'isOwner',
  ];
}

function reviewFields(draft: OwnerListingDraft): StepField[] {
  return [
    'visitDays',
    'visitAllDay',
    'visitFrom',
    'visitTo',
    ...when(asksShowing(draft), 'shownBy', 'secondaryPhone'),
    ...when(asksPapers(draft), 'heldDocs'),
    ...when(asksKhata(draft), 'khata'),
    // Proof of ownership is kept on the draft, so it needs one.
    ...when(Boolean(draft.serverId), 'documents'),
    ...when(asksReraApproval(draft), 'reraApproved'),
    ...when(draft.role === 'owner', 'noBrokerResponses', 'isExclusive'),
  ];
}

export function stepFields(step: DraftStep, draft: OwnerListingDraft): StepField[] {
  switch (step) {
    case 'basics':
      return basicsFields(draft);
    case 'location':
      return ['pincode', 'locality'];
    case 'details':
      return detailsFields(draft);
    case 'pricing':
      return pricingFields(draft);
    case 'photos':
      return ['photos', ...when(takesFloorPlans(propertyKind(draft.propertyType)), 'floorPlans'), 'title', 'description', 'video', 'videoUrl'];
    case 'amenities':
      return amenityFields(draft);
    case 'review':
      return reviewFields(draft);
  }
}

const COMPARED_BY_BUYERS = 'The details buyers compare first.';
const COMPARED_BY_PEOPLE = 'The details people compare first.';

function detailsCopy(draft: OwnerListingDraft): { title: string; lead?: string } {
  switch (postKind(draft)) {
    case 'pg':
      return { title: 'Tell us about the PG' };
    case 'flatmate':
      return { title: 'Which room is free?', lead: 'The room your new flatmate would take.' };
    case 'plot':
      return { title: draft.propertyType === 'agricultural' ? 'How big is the land?' : 'How big is the plot?', lead: COMPARED_BY_BUYERS };
    case 'shop':
      return { title: 'How big is the shop?', lead: COMPARED_BY_PEOPLE };
    case 'office':
    case 'commercial':
      return { title: 'How big is the space?', lead: COMPARED_BY_PEOPLE };
    case 'home':
      return { title: 'How big is it?', lead: COMPARED_BY_BUYERS };
  }
}

/** Each step's question, as the design words it. The review has its photo in place of one. */
export function stepCopy(
  step: Exclude<DraftStep, 'review'>,
  draft: OwnerListingDraft,
  /** The photos board draws no lead while a photo has failed: the failed card says what to do. */
  hasFailedPhoto = false,
): { title: string; lead?: string } {
  switch (step) {
    case 'basics':
      return { title: 'What are you listing?' };
    case 'location':
      return { title: 'Where is it?', lead: 'Buyers search by area.' };
    case 'details':
      return detailsCopy(draft);
    case 'pricing':
      if (draft.propertyType === 'pg') return { title: 'What does the rent cover?', lead: 'You set the rent per bed with your rooms.' };
      return { title: draft.purpose === 'rent' ? 'What is the rent?' : 'What is your price?' };
    case 'photos':
      return { title: 'What does it look like?', ...(hasFailedPhoto ? {} : { lead: 'The first is the cover. Tap one to change it.' }) };
    case 'amenities':
      return { title: 'What comes with it?', lead: 'Tap everything it has.' };
  }
}

export interface FurnishingNeed {
  min: number;
  /** Kinds of item with at least one of it. */
  picked: number;
  isMet: boolean;
  hint: string;
}

/**
 * How many kinds of item a furnished home must name, or null where none are
 * required. The same numbers as the shared rule that stops the step; the test
 * holds the two together.
 */
export function furnishingNeed(
  draft: Pick<OwnerListingDraft, 'category' | 'furnishing' | 'furnishingItems'>,
): FurnishingNeed | null {
  if (draft.category !== 'residential') return null;
  const min = draft.furnishing === 'fully_furnished' ? 3 : draft.furnishing === 'semi_furnished' ? 1 : 0;
  if (min === 0) return null;
  const picked = Object.values(draft.furnishingItems).filter((count) => count > 0).length;
  const hint =
    min === 1
      ? 'Pick at least 1 item that comes with a semi-furnished home.'
      : `Pick at least ${min} items that come with a fully furnished home.`;
  return { min, picked, isMet: picked >= min, hint };
}
