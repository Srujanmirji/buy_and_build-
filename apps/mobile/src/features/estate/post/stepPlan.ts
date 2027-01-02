import { amenityGroups, amenityQuestions, propertyKind } from '@buybuild/utils/listing-form/amenities';
import { takesFloorPlans } from '@buybuild/utils/listing-form/photo-tags';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { isAgentOrBuilder, pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { livingAsks } from '@buybuild/utils/listing-form/post-living';
import { SUBTYPE_OPTIONS, asksOccupancy, asksOwnership, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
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
    ...when(isAgentOrBuilder(draft), 'referralCode'),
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
    ...when(asksOwnership(draft), 'ownershipType'),
    ...when(isSale, 'isUnderLoan'),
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

/** Whether step 6 has a second page for the owner's rules: a rental and a PG do, a sale does not. */
export function hasRules(draft: Pick<OwnerListingDraft, 'propertyType' | 'purpose'>): boolean {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  return ask.homeRules || ask.nonVeg || ask.lockIn || ask.notice || ask.pgRules;
}

/** The rules an owner sets for a rental or a PG: step 6's second page. */
function ruleFields(draft: OwnerListingDraft): StepField[] {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const living = livingAsks(draft);
  return [
    ...when(ask.pgRules, 'gateClosesAt', 'guests'),
    ...when(ask.homeRules && !living.flatmates, 'tenants'),
    ...when(ask.nonVeg, 'nonVeg'),
    ...when(ask.homeRules, 'pets'),
    ...when(living.houseRules, 'allowedInHouse'),
    ...when(living.pg, 'pgNoticeDays', 'pgLockInDays'),
    ...when(ask.lockIn && !living.pg, 'lockInMonths'),
    ...when(ask.notice && !living.pg, 'noticeMonths'),
  ];
}

/** Whether a refused answer of step 6 is on its rules page. The owner's word closes the step, so it is on the last one. */
export const isOnRules = (field: string, draft: OwnerListingDraft): boolean =>
  hasRules(draft) && (field === 'isOwner' || ruleFields(draft).some((each) => each === field));

function amenityFields(draft: OwnerListingDraft): StepField[] {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  return [
    ...when(amenityGroups(draft.propertyType).length > 0, 'amenities'),
    ...when(ask.powerBackup, 'noPowerBackup'),
    ...when(ask.facing, 'facing'),
    ...when(ask.age, 'ageYears'),
    ...when(ask.water, 'waterSupply'),
    ...when(ask.gated, 'gatedSecurity'),
    ...when(ask.otherRooms, 'otherRooms'),
    ...when(ask.overlooking, 'overlooking'),
    ...ruleFields(draft),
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

interface StepCopy {
  title: string;
  lead?: string;
}

function detailsCopy(draft: OwnerListingDraft): StepCopy {
  switch (postKind(draft)) {
    case 'pg':
      return { title: 'Tell us about the PG', lead: 'Add each kind of room with its own rent.' };
    case 'flatmate':
      return { title: 'Which room is free?', lead: 'Start with the room your new flatmate will take.' };
    case 'plot':
      return {
        title: draft.propertyType === 'agricultural' ? 'How big is the land?' : 'How big is the plot?',
        lead: 'Type the two sides and we work out the area.',
      };
    case 'shop':
      return { title: 'How big is the shop?', lead: 'The front matters as much as the floor.' };
    case 'office':
      return { title: 'How big is the space?', lead: 'Companies look at size and seats first.' };
    case 'commercial':
      return { title: 'How big is the space?', lead: 'People compare these details first.' };
    case 'home':
      return { title: 'How big is it?', lead: 'Buyers compare these details first.' };
  }
}

/** What a page of the form knows beyond its answers. */
export interface PageState {
  /** Step 6's second page. */
  isRules?: boolean;
  /** An agent or builder, asked who they are first. */
  isWho?: boolean;
  isEditing?: boolean;
  isPostAgain?: boolean;
  /** A posted listing's code, under "Change your listing". */
  listingCode?: string;
  /** The property in one line, under the price's question. */
  summary?: string;
  /** How many things stop the photos step. */
  problems?: number;
}

const COUNTS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** Each page's question, as the design words it. */
export function stepCopy(step: DraftStep, draft: OwnerListingDraft, page: PageState = {}): StepCopy {
  const isPg = draft.propertyType === 'pg';
  switch (step) {
    case 'basics':
      if (page.isEditing) return { title: 'Change your listing', lead: page.listingCode };
      if (page.isPostAgain) return { title: 'Post it again', lead: 'Check each answer before you go on.' };
      return page.isWho ? { title: 'Tell us who you are' } : { title: 'What are you listing?', lead: 'Posting is free.' };
    case 'location':
      return { title: 'Where is it?', lead: 'Most buyers search by area, so pick the right one.' };
    case 'details':
      return detailsCopy(draft);
    case 'pricing':
      if (isPg) return { title: 'What does the rent cover?', lead: draft.pgName.trim() || undefined };
      return { title: draft.purpose === 'rent' ? 'What is the rent?' : 'What is your price?', lead: page.summary };
    case 'photos': {
      const { problems = 0 } = page;
      if (problems > 0) return { title: `${COUNTS[problems] ?? problems} ${problems === 1 ? 'thing' : 'things'} to fix` };
      return { title: 'What does it look like?', lead: 'The first photo is the cover. Tap any photo to change it.' };
    }
    case 'amenities':
      if (!page.isRules) return { title: 'What comes with it?', lead: draft.category === 'residential' ? 'Tap everything your home has.' : 'Tap everything it has.' };
      return isPg
        ? { title: 'Set your PG rules', lead: draft.pgName.trim() || undefined }
        : { title: 'Set your house rules', lead: 'Tenants see these before they ask.' };
    case 'review':
      return { title: 'What buyers will see' };
  }
}

/** The word at the right of the progress bar. */
export function stepName(step: DraftStep, draft: Pick<OwnerListingDraft, 'propertyType' | 'purpose'>, isRules = false): string {
  switch (step) {
    case 'basics':
      return 'Basics';
    case 'location':
      return 'Location';
    case 'details':
      return 'Details';
    case 'pricing':
      return draft.propertyType === 'pg' ? 'Charges' : draft.purpose === 'rent' ? 'Rent' : 'Price';
    case 'photos':
      return 'Photos';
    case 'amenities':
      return isRules ? 'Rules' : 'Amenities';
    case 'review':
      return 'Check everything';
  }
}

const listed = (parts: readonly string[]) =>
  parts.length < 2 ? parts.join() : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

/**
 * "Fix photo 5 and the title to go on": every problem of the photos step, or nothing when there is none.
 * A photo in `refused` can never go up, so it is only to be removed.
 */
export function fixLine(
  failedPhotos: readonly number[],
  errors: Partial<Record<keyof OwnerListingDraft, string>>,
  refused: readonly number[] = [],
): string {
  const removed = failedPhotos.filter((number) => refused.includes(number)).map((number) => `photo ${number}`);
  const fixed = [
    ...failedPhotos.filter((number) => !refused.includes(number)).map((number) => `photo ${number}`),
    ...(errors.title ? ['the title'] : []),
    ...(errors.description ? ['the description'] : []),
    ...(errors.videoUrl ? ['the YouTube link'] : []),
  ];
  if (removed.length === 0) return fixed.length > 0 ? `Fix ${listed(fixed)} to go on` : '';
  return `Remove ${listed(removed)}${fixed.length > 0 ? `, then fix ${listed(fixed)}` : ''} to go on`;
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
