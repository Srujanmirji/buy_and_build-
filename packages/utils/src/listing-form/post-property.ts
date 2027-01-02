import type { SubmitListingRequest } from '@buybuild/contracts/types';
import { MAX_RENT_PAISE, RENT_TOO_HIGH, areaProblem } from '@buybuild/contracts/listing-rules';
import { listingFieldProblem, type ListingTextField } from '@buybuild/contracts/contact-details';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';
import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX } from './furnishing-items.ts';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import type { ListingFields } from './listing-request.ts';
import {
  AMENITIES,
  OTHER_ROOM_OPTIONS,
  OVERLOOKING_OPTIONS,
  amenitiesFor,
  amenitiesToSend,
  amenityQuestions,
  legacyAmenityAnswers,
  type OtherRoom,
  type Overlooking,
} from './amenities.ts';
import { AREA_UNITS, inSqft, type AreaUnit } from './land-units.ts';
import type {
  CurrentCondition,
  Flooring,
  KitchenType,
  MaintenancePeriod,
  OpenSides,
  PaintingCharges,
  ParkingCharges,
  PriceDisplay,
  PriceInclude,
  RentMode,
  RentOffer,
  Utility,
} from './post-options.ts';
import { someOf } from './post-options.ts';
import { isCalendarDate } from './post-inputs.ts';
import { bighaSqftOf, pricingErrors, pricingFields, profileFields, restoreTerms, roadWidthFt, upTo } from './post-terms.ts';
import {
  EMPTY_BRANCHES,
  MAX_LOCK_IN_MONTHS,
  branchErrors,
  branchPricingErrors,
  branchSummary,
  commercialFields,
  commercialPricingFields,
  plotFields,
  restoreBranches,
  type BranchDraft,
} from './post-branches.ts';
import {
  EMPTY_LIVING,
  flatmateSummary,
  livingAmenityErrors,
  livingErrors,
  livingFields,
  livingPricingErrors,
  pgPricingSummary,
  restoreLiving,
  restoreRoom,
  roomBeds,
  roomFacilities,
  type LivingDraft,
  type RoomFacility,
} from './post-living.ts';
import { restoreReview, reviewErrors, reviewFields, type HeldDoc, type Khata, type ShownBy, type VisitDays } from './post-review.ts';

// Moved to land-units.ts; still importable from here.
export { AREA_UNITS, inSqft, type AreaUnit } from './land-units.ts';

/**
 * The owner's post-property form: what it holds, what each step needs, and
 * how it becomes a listing.
 *
 * Kept apart from the page so the rules can be tested without rendering it.
 * Every field is the text the owner typed; numbers are parsed only when the
 * listing is sent, so a half-typed price never becomes a wrong one.
 */
type PropertyType = SubmitListingRequest['propertyType'];
export type Category = 'residential' | 'commercial' | 'plot' | 'pg';
export type PostStep = 'basics' | 'location' | 'details' | 'pricing' | 'photos' | 'amenities' | 'review';
export const POST_STEPS: readonly PostStep[] = ['basics', 'location', 'details', 'pricing', 'photos', 'amenities', 'review'];

/** The steps this draft goes through: every kind has all seven (a PG's charges are on the pricing step since PR 4b). */
export function postSteps(_draft: Pick<OwnerListingDraft, 'propertyType'>): readonly PostStep[] {
  return POST_STEPS;
}

export const CATEGORIES: ReadonlyArray<{
  id: Category;
  label: string;
  types: ReadonlyArray<{ value: PropertyType; label: string }>;
}> = [
  {
    id: 'residential',
    label: 'Residential',
    types: [
      { value: 'apartment', label: 'Flat / Apartment' },
      // Separate since 2026-12-11: a house on its own plot is not a villa in a gated community.
      { value: 'independent_house', label: 'Independent house' },
      { value: 'villa', label: 'Villa' },
      { value: 'duplex', label: 'Duplex' },
      { value: 'penthouse', label: 'Penthouse' },
      { value: 'builder_floor', label: 'Builder floor' },
      { value: 'serviced_apartment', label: 'Serviced apartment' },
      { value: 'farmhouse', label: 'Farmhouse' },
      { value: 'other_residential', label: 'Other' },
    ],
  },
  {
    id: 'commercial',
    label: 'Commercial',
    types: [
      { value: 'commercial_office', label: 'Office' },
      { value: 'commercial_shop', label: 'Shop' },
      { value: 'warehouse', label: 'Warehouse' },
      { value: 'industrial', label: 'Industrial' },
      { value: 'hospitality', label: 'Hospitality' },
      { value: 'other_commercial', label: 'Other' },
    ],
  },
  {
    id: 'plot',
    label: 'Plot / Land',
    types: [
      { value: 'plot', label: 'Plot' },
      { value: 'agricultural', label: 'Agricultural land' },
    ],
  },
  {
    id: 'pg',
    label: 'PG / Co-living',
    types: [{ value: 'pg', label: 'PG / Hostel' }],
  },
];

const kindsIn = (id: Category): readonly string[] =>
  CATEGORIES.find((category) => category.id === id)?.types.map((type) => type.value) ?? [];

/**
 * What a form asking about several kinds at once still asks: bedrooms when some
 * kind is residential, furnishing when some kind is not land (offices, shops and
 * PGs have it, as their listings do). Both while no kind is picked.
 */
export function asksBedroomsFor(types: readonly string[]): boolean {
  return types.length === 0 || types.some((type) => kindsIn('residential').includes(type));
}

export function asksFurnishingFor(types: readonly string[]): boolean {
  return types.length === 0 || types.some((type) => !kindsIn('plot').includes(type));
}

/** Who is posting. Agents and builders post here too, and wait for approval (decided 2026-12-11). */
export type PosterRole = 'owner' | 'agent' | 'builder';
export const ROLE_OPTIONS: ReadonlyArray<{ value: PosterRole; label: string }> = [
  { value: 'owner', label: 'Owner' },
  { value: 'agent', label: 'Agent' },
  { value: 'builder', label: 'Builder' },
];

/** Who authorised an agent: a legal question, so it is asked, never assumed. */
export type AgentMandate = 'authorized_agent' | 'exclusive_agent';
export const MANDATE_OPTIONS: ReadonlyArray<{ value: AgentMandate; label: string }> = [
  { value: 'authorized_agent', label: 'Authorised by the owner' },
  { value: 'exclusive_agent', label: 'Exclusive mandate' },
];

export const TRANSACTION_OPTIONS = [
  { value: 'new', label: 'New property' },
  { value: 'resale', label: 'Resale' },
] as const;

export const OCCUPANCY_OPTIONS = [
  { value: 'whole', label: 'The whole place' },
  { value: 'sharing', label: 'On sharing basis' },
  { value: 'flatmates', label: 'Looking for a flatmate' },
] as const;

/** The relationship the API stores, from who is posting; '' until it is fully said. */
export function relationshipOf(draft: Pick<OwnerListingDraft, 'role' | 'agentMandate'>): ListingFields['relationship'] | '' {
  if (draft.role === 'owner') return 'owner';
  if (draft.role === 'builder') return 'developer_rep';
  return draft.role === 'agent' ? draft.agentMandate : '';
}

/** One kind of room in a PG, as the form holds it. */
export interface PgRoomDraft {
  id: string;
  /** Beds per room; '4' is four or more. */
  sharing: '1' | '2' | '3' | '4';
  /** Rupees per bed per month, as typed. */
  rent: string;
  hasAttachedBath: boolean;
  hasAc: boolean;
  /** How many beds are free; '' is not saying. */
  beds: string;
  /** Beds of this kind in all, 1–500; '' is not saying. */
  totalBeds: string;
  facilities: RoomFacility[];
}

export const SHARING_OPTIONS: ReadonlyArray<{ value: PgRoomDraft['sharing']; label: string }> = [
  { value: '1', label: 'Single room' },
  { value: '2', label: 'Twin sharing' },
  { value: '3', label: 'Triple sharing' },
  { value: '4', label: '4+ sharing' },
];
export const MAX_PG_ROOMS = 6;

/**
 * A room's key on the form; never sent. The app's Hermes has no `crypto`, so
 * there it is made from the time and Math.random, unique enough among six rooms.
 */
const roomId = (): string =>
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `room-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const newPgRoom = (sharing: PgRoomDraft['sharing'] = '2'): PgRoomDraft => ({
  id: roomId(),
  sharing,
  rent: '',
  hasAttachedBath: false,
  hasAc: false,
  beds: '',
  totalBeds: '',
  facilities: [],
});

/** The rooms with one more kind added: twin sharing first, single rooms after. Unchanged at MAX_PG_ROOMS. */
export function addPgRoom(rooms: readonly PgRoomDraft[]): PgRoomDraft[] {
  if (rooms.length >= MAX_PG_ROOMS) return [...rooms];
  return [...rooms, newPgRoom(rooms.length === 0 ? '2' : '1')];
}

export const PG_FOR_OPTIONS = [
  { value: 'men', label: 'Men' },
  { value: 'women', label: 'Women' },
  { value: 'anyone', label: 'Anyone' },
] as const;
export const PG_SUITABLE_OPTIONS = [
  { value: 'students', label: 'Students' },
  { value: 'working', label: 'Working people' },
] as const;
export const MEAL_OPTIONS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
] as const;

export type YesNo = '' | 'yes' | 'no';
export type TenantKind = 'family' | 'bachelor_men' | 'bachelor_women' | 'company';
export type Facing = 'north' | 'south' | 'east' | 'west' | 'north_east' | 'north_west' | 'south_east' | 'south_west';

export const TENANT_OPTIONS: ReadonlyArray<{ value: TenantKind; label: string }> = [
  { value: 'family', label: 'Family' },
  { value: 'bachelor_men', label: 'Bachelors (men)' },
  { value: 'bachelor_women', label: 'Bachelors (women)' },
  { value: 'company', label: 'Company lease' },
];

export const FACING_OPTIONS: ReadonlyArray<{ value: Facing; label: string }> = [
  { value: 'east', label: 'East' },
  { value: 'north', label: 'North' },
  { value: 'north_east', label: 'North-east' },
  { value: 'north_west', label: 'North-west' },
  { value: 'south', label: 'South' },
  { value: 'south_east', label: 'South-east' },
  { value: 'south_west', label: 'South-west' },
  { value: 'west', label: 'West' },
];



/** The commercial, land and lease answers (PR 4a) live in post-branches.ts; a PG's and a flatmate's (PR 4b) in post-living.ts. */
export interface OwnerListingDraft extends BranchDraft, LivingDraft {
  /** The server draft this form saves to once signed in; '' before there is one. */
  serverId: string;
  /** Purpose and relationship the server draft was started with: neither can be changed on it. */
  serverKey: string;
  role: PosterRole | '';
  /** Agents only. */
  agentMandate: AgentMandate | '';
  purpose: 'rent' | 'sale';
  /** Sale only. */
  transactionType: '' | 'new' | 'resale';
  /** A home for rent only: the whole place, a shared one, or a flatmate wanted. */
  occupancy: '' | 'whole' | 'sharing' | 'flatmates';
  category: Category;
  propertyType: PropertyType | '';
  pincode: string;
  /** Filled from the pincode, never typed: the district and state India Post gives. */
  city: string;
  state: string;
  locality: string;
  subLocality: string;
  /** The society or project, typed or picked from published projects. */
  projectName: string;
  towerName: string;
  landmark: string;
  directions: string;
  /** Never shown to the public: only the poster and our team see these. */
  unitNoPrivate: string;
  exactAddressPrivate: string;
  /** From "Use my current location", as text so a saved draft restores it; '' when not taken. */
  latitude: string;
  longitude: string;
  price: string;
  /** '' unsaid, '0' a 1 RK, '9' nine or more. */
  bedrooms: string;
  bathrooms: string;
  area: string;
  furnishing: '' | NonNullable<SubmitListingRequest['furnishing']>;
  parking: '' | 'none' | 'two_wheeler' | 'four_wheeler' | 'both';
  availableFrom: string;
  deposit: string;
  maintenance: string;
  possession: '' | 'ready' | 'under_construction';
  reraNumber: string;
  ownershipType: '' | NonNullable<ListingFields['ownershipType']>;
  carpetArea: string;
  floor: string;
  totalFloors: string;
  facing: '' | Facing;
  ageYears: string;
  balconies: string;
  amenities: string[];
  /** "None" picked for power backup, which stores no amenity key. Kept on the device only, never sent. */
  noPowerBackup: boolean;
  /** Homes only (onboarding PR 5a). */
  otherRooms: OtherRoom[];
  overlooking: Overlooking[];
  /** Item key to count, for a semi- or fully furnished home. Absent is not included. */
  furnishingItems: Record<string, number>;
  /** Rental house rules. '' is unanswered, which is not the same as 'no'. */
  tenants: TenantKind[];
  nonVeg: YesNo;
  pets: YesNo;
  /** 'none' is a home with no maintenance charge at all. */
  maintenanceIncluded: YesNo | 'none';
  /** 'none' is offered for land only. */
  waterSupply: '' | 'corporation' | 'borewell' | 'both' | 'none';
  gatedSecurity: YesNo;
  lockInMonths: string;
  noticeMonths: string;
  title: string;
  description: string;
  /** A YouTube walkthrough link as typed; empty is none. */
  videoUrl: string;
  isOwner: boolean;
  /** "Price negotiable", as buyers see it beside the price. */
  isNegotiable: boolean;
  /** A narrower kind within the type; see SUBTYPE_OPTIONS. */
  propertySubtype: string;
  /** For a shop or showroom: where it sits. */
  locatedIn: string;
  superBuiltUpArea: string;
  /** The unit the areas are typed in; sent as sq ft. */
  areaUnit: AreaUnit;
  isAllInclusive: boolean;
  isTaxExcluded: boolean;
  bookingAmount: string;
  annualDues: string;
  /** PG only: who it takes, and the rest of what PG seekers filter on. */
  pgFor: '' | 'men' | 'women' | 'anyone';
  pgSuitableFor: Array<'students' | 'working'>;
  meals: Array<'breakfast' | 'lunch' | 'dinner'>;
  /** HH:MM; '' is no curfew. */
  gateClosesAt: string;
  guests: YesNo;
  pgName: string;
  pgRooms: PgRoomDraft[];
  /** Home details (PR 3). Sizes in whole feet as typed, one row per bedroom. */
  bedroomSizes: Array<{ length: string; breadth: string }>;
  kitchenType: KitchenType | '';
  flooring: Flooring[];
  /** Car spaces, shown once there is car parking. */
  coveredParking: string;
  openParking: string;
  openSides: OpenSides | '';
  roadWidth: string;
  roadWidthUnit: 'ft' | 'm';
  currentCondition: CurrentCondition | '';
  isUnderLoan: YesNo;
  hasSimilarUnits: boolean;
  /** Sq ft in one bigha where the property is; used only while bigha is the unit. */
  bighaSqft: string;
  /** Price and terms (PR 3). For a sale, "Negotiable" here replaces the checkbox. */
  priceDisplay: PriceDisplay | '';
  priceIncludes: PriceInclude[];
  expectedRental: string;
  membershipCharge: string;
  /** '' with an amount typed is monthly. */
  maintenancePeriod: MaintenancePeriod | '';
  parkingCharges: ParkingCharges | '';
  paintingCharges: PaintingCharges | '';
  utilitiesIncluded: Utility[];
  rentOffers: RentOffer[];
  rentMode: RentMode | '';
  /** Percent as typed, agents and builders only. */
  brokerage: string;
  /** An agent's or builder's referral code, as typed. Fixed once the server draft starts. */
  referralCode: string;
  /**
   * Owners only. The one "agents may contact me" answer: sent as
   * shareWithAgents = !noBrokerResponses, and as itself so the old field agrees.
   */
  noBrokerResponses: boolean;
  /** The review step (onboarding PR 6b). '' days is no visit times given. */
  visitDays: '' | VisitDays;
  visitAllDay: boolean;
  /** HH:MM, used only when not all day. */
  visitFrom: string;
  visitTo: string;
  /** Private; not asked of a PG, flatmates or land. */
  shownBy: '' | ShownBy;
  /** Ten digits as typed after +91; private, given to buyers only with the main number. */
  secondaryPhone: string;
  /** Sale only: the papers the owner says they hold. */
  khata: '' | Khata;
  heldDocs: HeldDoc[];
  /** Land only. */
  reraApproved: YesNo;
  /** Owners only, private: listed only on BuyNBuild. */
  isExclusive: boolean;
}

export const EMPTY_DRAFT: OwnerListingDraft = {
  ...EMPTY_BRANCHES,
  ...EMPTY_LIVING,
  serverId: '',
  serverKey: '',
  role: '',
  agentMandate: '',
  purpose: 'rent',
  transactionType: '',
  occupancy: '',
  category: 'residential',
  propertyType: '',
  pincode: '',
  city: '',
  state: '',
  locality: '',
  subLocality: '',
  projectName: '',
  towerName: '',
  landmark: '',
  directions: '',
  unitNoPrivate: '',
  exactAddressPrivate: '',
  latitude: '',
  longitude: '',
  price: '',
  bedrooms: '',
  bathrooms: '',
  area: '',
  furnishing: '',
  parking: '',
  availableFrom: '',
  deposit: '',
  maintenance: '',
  possession: '',
  reraNumber: '',
  ownershipType: '',
  carpetArea: '',
  floor: '',
  totalFloors: '',
  facing: '',
  ageYears: '',
  balconies: '',
  amenities: [],
  noPowerBackup: false,
  otherRooms: [],
  overlooking: [],
  furnishingItems: {},
  tenants: [],
  nonVeg: '',
  pets: '',
  maintenanceIncluded: '',
  waterSupply: '',
  gatedSecurity: '',
  lockInMonths: '',
  noticeMonths: '',
  title: '',
  description: '',
  videoUrl: '',
  isOwner: false,
  isNegotiable: false,
  propertySubtype: '',
  locatedIn: '',
  superBuiltUpArea: '',
  areaUnit: 'sqft',
  isAllInclusive: false,
  isTaxExcluded: false,
  bookingAmount: '',
  annualDues: '',
  pgFor: '',
  pgSuitableFor: [],
  meals: [],
  gateClosesAt: '',
  guests: '',
  pgName: '',
  pgRooms: [],
  bedroomSizes: [],
  kitchenType: '',
  flooring: [],
  coveredParking: '',
  openParking: '',
  openSides: '',
  roadWidth: '',
  roadWidthUnit: 'ft',
  currentCondition: '',
  isUnderLoan: '',
  hasSimilarUnits: false,
  bighaSqft: '',
  priceDisplay: '',
  priceIncludes: [],
  expectedRental: '',
  membershipCharge: '',
  maintenancePeriod: '',
  parkingCharges: '',
  paintingCharges: '',
  utilitiesIncluded: [],
  rentOffers: [],
  rentMode: '',
  brokerage: '',
  referralCode: '',
  noBrokerResponses: false,
  visitDays: '',
  visitAllDay: true,
  visitFrom: '',
  visitTo: '',
  shownBy: '',
  secondaryPhone: '',
  khata: '',
  heldDocs: [],
  reraApproved: '',
  isExclusive: false,
};

const isHome = (draft: OwnerListingDraft) => draft.category === 'residential';
const isPlot = (draft: Pick<OwnerListingDraft, 'category'>) => draft.category === 'plot';
export const isPg = (draft: Pick<OwnerListingDraft, 'propertyType'>) => draft.propertyType === 'pg';

/** An area of this draft in whole sq ft, in the unit it was typed in. */
export const areaSqft = (draft: Pick<OwnerListingDraft, 'areaUnit' | 'bighaSqft'>, text: string) =>
  inSqft(text, draft.areaUnit, bighaSqftOf(draft));

/** Ownership (freehold, leasehold...) is asked of a sale and of commercial space for rent, as on the big portals. */
export const asksOwnership = (draft: Pick<OwnerListingDraft, 'purpose' | 'category'>) =>
  draft.purpose === 'sale' || draft.category === 'commercial';

type AreaDraft = Pick<OwnerListingDraft, 'category' | 'area' | 'superBuiltUpArea' | 'carpetArea' | 'areaUnit' | 'bighaSqft'>;

/** The area text to use: a plot's own, else the first given of built-up, super built-up, carpet. */
function givenAreaText(draft: AreaDraft): string {
  const texts = isPlot(draft) ? [draft.area] : [draft.area, draft.superBuiltUpArea, draft.carpetArea];
  return texts.find((text) => areaSqft(draft, text) !== undefined) ?? '';
}

/** That area in whole sq ft; undefined when none was given. */
export const givenAreaSqft = (draft: AreaDraft) => areaSqft(draft, givenAreaText(draft));

/** What is wrong with a PG's room list, or null. */
function pgRoomsProblem(rooms: readonly PgRoomDraft[]): string | null {
  if (rooms.length === 0) return 'Add at least one kind of room with its rent per bed.';
  if (rooms.some((room) => parseRupeesToPaise(room.rent) === null)) return 'Enter the rent per bed for each kind of room.';
  if (rooms.some((room) => (parseRupeesToPaise(room.rent) ?? 0) > MAX_RENT_PAISE)) return RENT_TOO_HIGH;
  const kinds = new Set(rooms.map((room) => `${room.sharing}/${room.hasAttachedBath}/${room.hasAc}`));
  if (kinds.size < rooms.length) return 'Each kind of room appears once. Change the sharing, bath or AC on one.';
  return null;
}

/** Whole, positive and believable: an area of 0 or "about 1200" is not one. */
function wholeNumber(text: string): number | undefined {
  const value = Number(text.replace(/[,\s]/g, ''));
  return text.trim() !== '' && Number.isInteger(value) && value > 0 ? value : undefined;
}

/** The longest notice in months the contract takes. */
export const MAX_NOTICE_MONTHS = 12;

/** The API refuses a longer one. */
export const RERA_MAX = 60;

/** The shape the API takes for a referral code (the contract's pattern). */
const REFERRAL_CODE_FORMAT = /^[A-Z0-9]{4,16}$/;

/** The draft fields that hold typed text. */
type DraftTextKey = {
  [K in keyof OwnerListingDraft]: OwnerListingDraft[K] extends string | string[] ? K : never;
}[keyof OwnerListingDraft];

/**
 * Each text a buyer reads, the draft field it is typed in and the step that
 * asks it, so the form refuses contact details where the API would. The city
 * and state come from the pincode, not typing; the API still checks them.
 */
export const FORM_TEXT_FIELDS: ReadonlyArray<{ key: DraftTextKey; field: ListingTextField; step: PostStep }> = [
  { key: 'locality', field: 'localityPublic', step: 'location' },
  { key: 'projectName', field: 'projectName', step: 'location' },
  { key: 'subLocality', field: 'subLocality', step: 'location' },
  { key: 'towerName', field: 'towerName', step: 'location' },
  { key: 'landmark', field: 'landmark', step: 'location' },
  { key: 'directions', field: 'directions', step: 'location' },
  { key: 'pgName', field: 'pgName', step: 'details' },
  { key: 'reraNumber', field: 'reraNumber', step: 'details' },
  { key: 'idealFor', field: 'idealFor', step: 'details' },
  { key: 'currentBusiness', field: 'currentBusiness', step: 'details' },
  { key: 'title', field: 'title', step: 'photos' },
  { key: 'description', field: 'description', step: 'photos' },
];

/** What is still missing on a step, as words the owner can act on. Empty means done. */
export function stepErrors(
  step: PostStep,
  draft: OwnerListingDraft,
  /** The signed-in number, when known: a second number may not be the same one. */
  accountPhone?: string,
): Partial<Record<keyof OwnerListingDraft, string>> {
  // A field's own rule (a title's length, say) is said before contact details.
  return { ...contactErrors(step, draft), ...fieldErrors(step, draft, accountPhone) };
}

/** The step's text fields that hold a phone number, email or link, with the API's words. */
function contactErrors(step: PostStep, draft: OwnerListingDraft): Partial<Record<keyof OwnerListingDraft, string>> {
  const errors: Partial<Record<keyof OwnerListingDraft, string>> = {};
  for (const { key, field, step: on } of FORM_TEXT_FIELDS) {
    const problem = on === step ? listingFieldProblem(field, draft[key]) : null;
    if (problem) errors[key] = problem;
  }
  return errors;
}

function fieldErrors(
  step: PostStep,
  draft: OwnerListingDraft,
  accountPhone?: string,
): Partial<Record<keyof OwnerListingDraft, string>> {
  const errors: Partial<Record<keyof OwnerListingDraft, string>> = {};

  if (step === 'review') return reviewErrors(draft, accountPhone);

  if (step === 'basics') {
    if (draft.role === '') errors.role = 'Say whether you are the owner, an agent or the builder.';
    else if (draft.role === 'agent' && draft.agentMandate === '') {
      errors.agentMandate = 'Say how the owner authorised you to list it.';
    }
    if (draft.role !== 'owner' && draft.referralCode.trim() !== '' && !REFERRAL_CODE_FORMAT.test(draft.referralCode.trim().toUpperCase())) {
      errors.referralCode = 'A referral code is 4 to 16 letters and numbers, with no spaces or dashes.';
    }
    if (draft.propertyType === '') errors.propertyType = 'Choose what kind of property it is.';
    // Buyers filter by it (office, shop or showroom, warehouse, residential or farm plot...): asked wherever there are kinds to pick.
    else if (
      (draft.category === 'commercial' || draft.category === 'plot') &&
      SUBTYPE_OPTIONS[draft.propertyType] &&
      draft.propertySubtype === ''
    ) {
      errors.propertySubtype = 'Choose which kind it is, so the right buyers find it.';
    }
  }

  if (step === 'location') {
    if (!/^\d{6}$/.test(draft.pincode)) errors.pincode = 'Enter the 6-digit pincode.';
    // Six digits that no place has: none starts with 0, and a looked-up one fills in the city.
    else if (draft.pincode.startsWith('0') || draft.city === '') {
      errors.pincode = 'We could not find that pincode. Check it and try again.';
    }
    if (draft.locality.trim() === '') errors.locality = 'Enter the area or locality, e.g. Vidyanagar.';
    const emoji = areaProblem(draft.locality);
    if (emoji) errors.locality = emoji;
  }

  if (step === 'details' && isPg(draft)) {
    if (draft.pgFor === '') errors.pgFor = 'Say whether the PG is for men, women or anyone.';
    const rooms = pgRoomsProblem(draft.pgRooms);
    if (rooms) errors.pgRooms = rooms;
    if (draft.deposit.trim() !== '' && parseRupeesToPaise(draft.deposit) === null) {
      errors.deposit = 'Enter an amount in rupees, or leave it empty.';
    }
    return { ...livingErrors(draft), ...errors };
  }

  if (step === 'pricing') return { ...pricingErrors(draft), ...branchPricingErrors(draft), ...livingPricingErrors(draft) };

  if (step === 'details') {
    if (isHome(draft) && draft.bedrooms === '') errors.bedrooms = 'Choose how many bedrooms.';
    if (draft.areaUnit === 'bigha' && bighaSqftOf(draft) === undefined) {
      errors.bighaSqft = 'Say how many sq ft a bigha is where the property is.';
    } else if (givenAreaSqft(draft) === undefined) {
      const unit = AREA_UNITS.find((option) => option.value === draft.areaUnit)?.label ?? 'sq ft';
      // Portals take one of the three; the error sits on the first field.
      errors.area = isPlot(draft)
        ? `Enter the plot area in ${unit}.`
        : `Enter the built-up, super built-up or carpet area in ${unit}. One is enough.`;
    }
    if (draft.purpose === 'sale' && draft.possession === 'under_construction') {
      const rera = draft.reraNumber.trim();
      if (rera === '') {
        errors.reraNumber = 'Enter the RERA registration number. Every under-construction project for sale must have one.';
      } else if (rera.length > RERA_MAX) {
        errors.reraNumber = `A RERA number is at most ${RERA_MAX} characters.`;
      }
    }
    // The server refuses both; said here, on the field, before the last step.
    const floor = floorNumber(draft.floor);
    const floors = wholeNumber(draft.totalFloors);
    if (!isPlot(draft) && floor !== undefined && floors !== undefined && floor > floors) {
      errors.floor = `Floor ${floor} is above the building's ${floors} floors. Check both.`;
    }
    const carpet = areaSqft(draft, draft.carpetArea);
    const builtUp = areaSqft(draft, draft.area);
    const superBuiltUp = areaSqft(draft, draft.superBuiltUpArea);
    const larger = builtUp ?? superBuiltUp;
    if (!isPlot(draft) && carpet !== undefined && larger !== undefined && carpet > larger) {
      errors.carpetArea = `Carpet area is the floor inside the walls, so it cannot be more than the ${builtUp === undefined ? 'super ' : ''}built-up area.`;
    }
    // A browser's date field always gives a real day; the app's is typed, and the server refuses anything else.
    if (draft.availableFrom !== '' && !isCalendarDate(draft.availableFrom)) {
      errors.availableFrom = 'Enter the day, month and year, e.g. 15-01-2027, or leave it empty.';
    }
    if (!isPlot(draft) && draft.roadWidth.trim() !== '' && roadWidthFt(draft) === undefined) {
      errors.roadWidth = 'Enter the road width, up to 1,000 ft, or leave it empty.';
    }
    // As on the big portals: "furnished" means at least three items, "semi" at least one.
    const itemKinds = Object.values(draft.furnishingItems).filter((count) => count > 0).length;
    if (isHome(draft) && draft.furnishing === 'fully_furnished' && itemKinds < 3) {
      errors.furnishingItems = 'Pick at least three items that come with a fully furnished home.';
    } else if (isHome(draft) && draft.furnishing === 'semi_furnished' && itemKinds < 1) {
      errors.furnishingItems = 'Pick at least one item that comes with a semi-furnished home.';
    }
    Object.assign(errors, branchErrors(draft));
  }

  if (step === 'photos') {
    const title = draft.title.trim();
    if (title.length < 3 || title.length > 200) errors.title = 'Give the listing a title of 3 to 200 characters.';
    if (draft.videoUrl.trim() !== '' && normaliseYouTubeUrl(draft.videoUrl) === null) {
      errors.videoUrl = 'Paste a YouTube link.';
    }
  }

  if (step === 'amenities') {
    if (!draft.isOwner) errors.isOwner = CONFIRMATION[draft.role || 'owner'].error;
    const asksLockIn = amenityQuestions(draft.propertyType, draft.purpose).lockIn;
    if (asksLockIn && draft.lockInMonths.trim() !== '' && upTo(draft.lockInMonths, MAX_LOCK_IN_MONTHS) === undefined) {
      errors.lockInMonths = 'Enter a lock-in of up to 120 months, or leave it empty.';
    }
    const asksNotice = amenityQuestions(draft.propertyType, draft.purpose).notice && !isPg(draft);
    if (asksNotice && draft.noticeMonths.trim() !== '' && upTo(draft.noticeMonths, MAX_NOTICE_MONTHS) === undefined) {
      errors.noticeMonths = 'Enter a notice of up to 12 months, or leave it empty.';
    }
    // A browser's time field always gives HH:MM; the app's is typed, and the server refuses anything else.
    if (isPg(draft) && draft.gateClosesAt !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.gateClosesAt)) {
      errors.gateClosesAt = 'Enter the time as HH:MM, e.g. 22:30, or leave it empty.';
    }
    Object.assign(errors, livingAmenityErrors(draft));
  }

  return errors;
}

/**
 * One line of what a finished step said, shown beside it in the step list:
 * "Owner · Sell · Flat / Apartment · Resale". Empty when there is nothing to show.
 */
export function stepSummary(step: PostStep, draft: OwnerListingDraft): string {
  const labelOf = <T extends string>(options: ReadonlyArray<{ value: T; label: string }>, value: string) =>
    options.find((option) => option.value === value)?.label ?? '';
  const parts =
    step === 'basics'
      ? [
          labelOf(ROLE_OPTIONS, draft.role),
          draft.purpose === 'sale' ? 'Sell' : 'Rent out',
          labelOf(CATEGORIES.flatMap((category) => category.types), draft.propertyType),
          draft.purpose === 'sale' ? labelOf(TRANSACTION_OPTIONS, draft.transactionType) : '',
        ]
      : step === 'location'
        ? [draft.projectName, draft.locality, draft.city]
        : step === 'details'
          ? detailsSummary(draft)
          : step === 'pricing'
            ? pricingSummary(draft)
            : step === 'photos'
              ? [draft.title]
              : [];
  return parts.map((part) => part.trim()).filter(Boolean).join(' · ');
}

const FURNISHING_LABELS: Record<string, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Fully furnished',
};

/** "3 BHK", "1,400 sq ft", "Semi-furnished"; a PG's name, who it is for and its kinds of room. */
function detailsSummary(draft: OwnerListingDraft): string[] {
  if (isPg(draft)) {
    const kinds = draft.pgRooms.length;
    const audience = PG_FOR_OPTIONS.find((option) => option.value === draft.pgFor)?.label ?? '';
    return [draft.pgName.trim(), audience, kinds ? `${kinds} kind${kinds === 1 ? '' : 's'} of room` : ''];
  }
  const rooms =
    !isHome(draft) || draft.bedrooms === ''
      ? ''
      : draft.bedrooms === '0'
        ? '1 RK'
        : `${draft.bedrooms === '9' ? '9+' : draft.bedrooms} BHK`;
  const areaText = givenAreaText(draft);
  const typed = Number(areaText.replace(/,/g, ''));
  const unit = AREA_UNITS.find((option) => option.value === draft.areaUnit)?.label ?? 'sq ft';
  const area = areaText.trim() !== '' && typed > 0 ? `${typed.toLocaleString('en-IN')} ${unit}` : '';
  if (isPlot(draft) || draft.category === 'commercial') {
    const type = CATEGORIES.flatMap((category) => category.types).find((option) => option.value === draft.propertyType);
    return [type?.label ?? '', area, branchSummary(draft)];
  }
  return [flatmateSummary(draft, rooms) || rooms, area, FURNISHING_LABELS[draft.furnishing] ?? ''];
}

/** "₹65,00,000 · Negotiable", or "₹18,000 a month · Deposit ₹50,000". */
function pricingSummary(draft: OwnerListingDraft): string[] {
  if (isPg(draft)) return pgPricingSummary(draft);
  const price = parseRupeesToPaise(draft.price);
  if (price === null) return [];
  if (draft.purpose === 'sale') {
    const shown = draft.priceDisplay === 'negotiable' ? 'Negotiable' : draft.priceDisplay === 'onwards' ? 'Onwards' : '';
    return [formatINR(price), shown];
  }
  const deposit = parseRupeesToPaise(draft.deposit);
  return [`${formatINR(price)} a month`, deposit === null ? '' : `Deposit ${formatINR(deposit)}`];
}

/** "2 BHK flat for rent in Vidyanagar" — a title nobody has to think of. */
export function suggestedTitle(draft: OwnerListingDraft): string {
  const type = CATEGORIES.flatMap((category) => category.types).find(
    (option) => option.value === draft.propertyType,
  );
  const noun = type ? type.label.split(' / ')[0]!.toLowerCase() : 'property';
  const rooms =
    isHome(draft) && draft.bedrooms !== ''
      ? draft.bedrooms === '0'
        ? '1 RK '
        : `${draft.bedrooms === '9' ? '9+' : draft.bedrooms} BHK `
      : '';
  const place = draft.locality.trim();
  if (isPg(draft)) {
    const who = draft.pgFor === 'men' ? ' for men' : draft.pgFor === 'women' ? ' for women' : '';
    return `${draft.pgName.trim() || 'PG'}${who}${place ? ` in ${place}` : ''}`;
  }

  return `${rooms}${noun} for ${draft.purpose === 'rent' ? 'rent' : 'sale'}${place ? ` in ${place}` : ''}`
    .replace(/^./, (first) => first.toUpperCase());
}

/** The draft as the shared request mapping takes it. Call only once every step is valid. */
export function toFields(draft: OwnerListingDraft): ListingFields {
  const isRent = draft.purpose === 'rent';
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const price = parseRupeesToPaise(draft.price) ?? undefined;
  const money = (text: string) => (text.trim() === '' ? undefined : (parseRupeesToPaise(text) ?? undefined));
  const relationship = relationshipOf(draft) || 'owner';
  const maintenancePaise =
    isPlot(draft) || isPg(draft) ? undefined : draft.maintenanceIncluded === 'none' ? 0 : money(draft.maintenance);

  return {
    purpose: draft.purpose,
    propertyType: draft.propertyType as PropertyType,
    // Who is posting, confirmed by the checkbox on the last step.
    relationship,
    transactionType: draft.purpose === 'sale' ? draft.transactionType || undefined : undefined,
    occupancy: asksOccupancy(draft) ? draft.occupancy || undefined : undefined,
    subLocality: text(draft.subLocality),
    projectName: text(draft.projectName),
    towerName: text(draft.towerName),
    landmark: text(draft.landmark),
    directions: text(draft.directions),
    unitNoPrivate: text(draft.unitNoPrivate),
    exactAddressPrivate: text(draft.exactAddressPrivate),
    title: draft.title,
    description: draft.description,
    videoUrl: normaliseYouTubeUrl(draft.videoUrl) ?? undefined,
    localityPublic: draft.locality,
    city: draft.city,
    state: draft.state,
    pincode: draft.pincode,
    latitude: draft.latitude === '' ? undefined : Number(draft.latitude),
    longitude: draft.longitude === '' ? undefined : Number(draft.longitude),
    salePricePaise: isRent ? undefined : price,
    monthlyRentPaise: isRent ? price : undefined,
    securityDepositPaise: isRent ? money(draft.deposit) : undefined,
    maintenancePaise,
    maintenancePeriod: maintenancePaise ? draft.maintenancePeriod || 'monthly' : undefined,
    availableFrom: draft.availableFrom || undefined,
    bedrooms: isHome(draft) && draft.bedrooms !== '' ? Number(draft.bedrooms) : undefined,
    bathrooms: isHome(draft) ? wholeNumber(draft.bathrooms) : undefined,
    builtUpAreaSqft: isPlot(draft) ? undefined : areaSqft(draft, draft.area),
    plotAreaSqft: isPlot(draft) ? areaSqft(draft, draft.area) : undefined,
    superBuiltUpAreaSqft: isPlot(draft) ? undefined : areaSqft(draft, draft.superBuiltUpArea),
    areaUnit: isPg(draft) ? undefined : draft.areaUnit,
    propertySubtype: draft.propertySubtype || undefined,
    locatedIn: draft.propertyType === 'commercial_shop' && draft.locatedIn ? (draft.locatedIn as NonNullable<ListingFields['locatedIn']>) : undefined,
    furnishing: isPlot(draft) ? undefined : draft.furnishing || undefined,
    parking: isPlot(draft) ? undefined : draft.parking || undefined,
    possession: isRent ? undefined : draft.possession || undefined,
    reraNumber: draft.reraNumber,
    ownershipType: asksOwnership(draft) ? draft.ownershipType || undefined : undefined,
    carpetAreaSqft: isPlot(draft) ? undefined : areaSqft(draft, draft.carpetArea),
    propertyFloor: isPlot(draft) ? undefined : floorNumber(draft.floor),
    totalFloors: isPlot(draft) ? undefined : wholeNumber(draft.totalFloors),
    // Step 5 asks only what fits this kind of property; an answer given
    // before the owner changed the kind is not sent.
    facing: ask.facing ? draft.facing || undefined : undefined,
    propertyAgeYears: ask.age ? countOf(draft.ageYears) : undefined,
    balconies: isHome(draft) ? countOf(draft.balconies) : undefined,
    amenities: amenitiesToSend(draft),
    // Empty when the kind asks, so unticking the last one clears it on an edit.
    otherRooms: ask.otherRooms ? someOf(OTHER_ROOM_OPTIONS, draft.otherRooms) : undefined,
    overlooking: ask.overlooking ? someOf(OVERLOOKING_OPTIONS, draft.overlooking) : undefined,
    // Only a furnished home has items; switching back to unfurnished drops them.
    furnishingItems:
      !isPlot(draft) && (draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished')
        ? draft.furnishingItems
        : undefined,
    // A flatmate is not asked who may rent: the poster already lives there.
    preferredTenants: ask.homeRules && draft.occupancy !== 'flatmates' && draft.tenants.length ? draft.tenants : undefined,
    nonVegAllowed: ask.nonVeg ? yesNo(draft.nonVeg) : undefined,
    petsAllowed: ask.homeRules ? yesNo(draft.pets) : undefined,
    isMaintenanceIncluded:
      ask.maintenance && draft.maintenanceIncluded !== 'none' ? yesNo(draft.maintenanceIncluded) : undefined,
    waterSupply: ask.water && (draft.waterSupply !== 'none' || isPlot(draft)) ? draft.waterSupply || undefined : undefined,
    hasGatedSecurity: ask.gated ? yesNo(draft.gatedSecurity) : undefined,
    lockInMonths: ask.lockIn ? upTo(draft.lockInMonths, MAX_LOCK_IN_MONTHS) : undefined,
    // A PG's notice is in days (pgNoticeDays).
    noticeMonths: ask.notice && !isPg(draft) ? upTo(draft.noticeMonths, MAX_NOTICE_MONTHS) : undefined,
    ...profileFields(draft),
    ...pricingFields(draft, relationship),
    ...commercialFields(draft),
    ...plotFields(draft),
    ...commercialPricingFields(draft),
    ...livingFields(draft),
    ...(isPg(draft) ? pgFields(draft) : {}),
    ...reviewFields(draft),
  };
}

/** Trimmed, or not sent at all. */
function text(value: string): string | undefined {
  return value.trim() || undefined;
}

/** Whole place, sharing or flatmate: asked of a home for rent, not of a PG, which is always shared. */
export function asksOccupancy(draft: Pick<OwnerListingDraft, 'purpose' | 'category'>): boolean {
  return draft.purpose === 'rent' && draft.category === 'residential';
}

/** What the poster confirms on the last step, in their own role's words. */
export const CONFIRMATION: Record<PosterRole, { label: string; error: string }> = {
  owner: { label: 'I own this property.', error: 'Confirm that you own this property.' },
  agent: {
    label: 'The owner has authorised me to list this property.',
    error: "Confirm that the owner authorised you to list it.",
  },
  builder: {
    label: 'I represent the developer of this property.',
    error: 'Confirm that you represent the developer.',
  },
};

/** A PG prices per bed and has none of a home's rooms or areas; the server sets the rent to the cheapest bed. */
function pgFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const rooms = draft.pgRooms.map((room) => ({
    sharing: Number(room.sharing),
    rentPaise: parseRupeesToPaise(room.rent) ?? 0,
    hasAttachedBath: room.hasAttachedBath,
    hasAc: room.hasAc,
    bedsAvailable: countOf(room.beds) ?? null,
    totalBeds: roomBeds(room),
    facilities: roomFacilities(room),
  }));
  return {
    purpose: 'rent',
    monthlyRentPaise: Math.min(...rooms.map((room) => room.rentPaise)),
    bedrooms: undefined,
    bathrooms: undefined,
    balconies: undefined,
    builtUpAreaSqft: undefined,
    superBuiltUpAreaSqft: undefined,
    carpetAreaSqft: undefined,
    furnishingItems: undefined,
    preferredTenants: undefined,
    pgFor: draft.pgFor || undefined,
    pgSuitableFor: draft.pgSuitableFor,
    meals: draft.meals,
    gateClosesAt: draft.gateClosesAt || undefined,
    guestsAllowed: yesNo(draft.guests),
    pgName: draft.pgName,
    pgRoomOptions: rooms,
  };
}

/** A count where 0 is a real answer: a new building, no balcony, no lock-in. */
function countOf(text: string): number | undefined {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(value) && value >= 0 ? value : undefined;
}

/** "G" or 0 is the ground floor. */
function floorNumber(text: string): number | undefined {
  return /^g$/i.test(text.trim()) ? 0 : countOf(text);
}

function yesNo(answer: YesNo): boolean | undefined {
  return answer === '' ? undefined : answer === 'yes';
}

/**
 * A saved draft (already JSON-parsed) back into the form, keeping only what this
 * version understands. Anything unreadable gives the empty draft. Storage is the
 * caller's: the web keeps it in localStorage (post-draft-storage.ts).
 */
export function restoreDraft(parsed: unknown): OwnerListingDraft {
  try {
    if (parsed === null || typeof parsed !== 'object') return EMPTY_DRAFT;
    // Only the keys this version knows, each with the type it expects.
    const saved = parsed as Record<string, unknown>;
    const restored = { ...EMPTY_DRAFT };
    for (const key of Object.keys(EMPTY_DRAFT) as (keyof OwnerListingDraft)[]) {
      if (typeof saved[key] === typeof EMPTY_DRAFT[key]) {
        (restored as Record<string, unknown>)[key] = saved[key];
      }
    }
    // A choice from an older version of the form, or an edited one, is dropped
    // rather than sent: the server would refuse it at the very last step.
    const category = CATEGORIES.find((option) => option.id === restored.category);
    if (restored.purpose !== 'rent' && restored.purpose !== 'sale') restored.purpose = EMPTY_DRAFT.purpose;
    if (!ROLE_OPTIONS.some((option) => option.value === restored.role)) restored.role = '';
    if (!MANDATE_OPTIONS.some((option) => option.value === restored.agentMandate)) restored.agentMandate = '';
    if (!TRANSACTION_OPTIONS.some((option) => option.value === restored.transactionType)) restored.transactionType = '';
    if (!OCCUPANCY_OPTIONS.some((option) => option.value === restored.occupancy)) restored.occupancy = '';
    if (!category) restored.category = EMPTY_DRAFT.category;
    if (!category?.types.some((option) => option.value === restored.propertyType)) restored.propertyType = '';
    // Lists from an older or edited draft keep only values this form offers.
    restored.amenities = Array.isArray(saved.amenities)
      ? saved.amenities.filter((value): value is string => typeof value === 'string' && value in AMENITIES)
      : [];
    restored.furnishingItems = Object.fromEntries(
      Object.entries(saved.furnishingItems && typeof saved.furnishingItems === 'object' ? saved.furnishingItems : {}).filter(
        (entry): entry is [string, number] =>
          FURNISHING_ITEMS.some((option) => option.value === entry[0]) &&
          Number.isInteger(entry[1]) &&
          (entry[1] as number) >= 1 &&
          (entry[1] as number) <= FURNISHING_ITEM_MAX,
      ),
    );
    restored.pgSuitableFor = Array.isArray(saved.pgSuitableFor)
      ? saved.pgSuitableFor.filter((value): value is 'students' | 'working' => value === 'students' || value === 'working')
      : [];
    restored.meals = Array.isArray(saved.meals)
      ? saved.meals.filter((value): value is 'breakfast' | 'lunch' | 'dinner' => MEAL_OPTIONS.some((option) => option.value === value))
      : [];
    if (!['', 'men', 'women', 'anyone'].includes(restored.pgFor)) restored.pgFor = '';
    restored.pgRooms = Array.isArray(saved.pgRooms)
      ? saved.pgRooms
          .filter((room): room is PgRoomDraft => SHARING_OPTIONS.some((option) => option.value === (room as PgRoomDraft)?.sharing))
          .slice(0, MAX_PG_ROOMS)
          .map((room) => ({
            ...newPgRoom(room.sharing),
            rent: String(room.rent ?? ''),
            beds: String(room.beds ?? ''),
            hasAttachedBath: room.hasAttachedBath === true,
            hasAc: room.hasAc === true,
            ...restoreRoom(room),
          }))
      : [];
    restored.tenants = Array.isArray(saved.tenants)
      ? saved.tenants.filter((value): value is TenantKind => TENANT_OPTIONS.some((option) => option.value === value))
      : [];
    const back = {
      ...restored,
      ...restoreTerms(saved, restored),
      ...restoreBranches(saved),
      ...restoreLiving(saved),
      ...restoreReview(restored),
      otherRooms: someOf(OTHER_ROOM_OPTIONS, saved.otherRooms),
      overlooking: someOf(OVERLOOKING_OPTIONS, saved.overlooking),
    };
    return { ...back, ...legacyAmenityAnswers(back) };
  } catch {
    return EMPTY_DRAFT;
  }
}

/** The sale price per sq ft in whole rupees, once both are given; null for rentals. */
export function ratePerSqft(draft: AreaDraft & Pick<OwnerListingDraft, 'purpose' | 'price'>): number | null {
  if (draft.purpose !== 'sale') return null;
  const paise = parseRupeesToPaise(draft.price);
  const area = givenAreaSqft(draft);
  if (paise === null || area === undefined || area <= 0) return null;
  return Math.round(paise / 100 / area);
}

/**
 * How complete the listing is, 0–100, for the meter beside the steps: the
 * required facts count most, and each optional detail a buyer looks for adds
 * a little. Listings with more detail get more enquiries; this says so.
 */
export function propertyScore(draft: OwnerListingDraft): number {
  const checks: Array<[boolean, number]> = [
    [draft.propertyType !== '', 10],
    [/^[1-9]\d{5}$/.test(draft.pincode) && draft.locality.trim() !== '', 10],
    [parseRupeesToPaise(draft.price) !== null, 10],
    [givenAreaSqft(draft) !== undefined, 10],
    [draft.latitude !== '', 10],
    [draft.title.trim().length >= 3, 5],
    [draft.description.trim().length >= 40, 10],
    [draft.furnishing !== '', 5],
    [Object.keys(draft.furnishingItems).length > 0, 5],
    [amenitiesFor(draft.propertyType, draft.amenities).length > 0, 10],
    [draft.facing !== '', 5],
    [draft.parking !== '', 5],
    [draft.floor !== '', 5],
  ];
  return checks.reduce((total, [isDone, points]) => total + (isDone ? points : 0), 0);
}

/** The follow-up "what kind" question per property type, as the big portals ask it. */
export const SUBTYPE_OPTIONS: Partial<Record<string, { legend: string; options: ReadonlyArray<{ value: string; label: string }> }>> = {
  commercial_office: {
    legend: 'What kind of office is it?',
    options: [
      { value: 'ready_to_move', label: 'Ready to move office space' },
      { value: 'bare_shell', label: 'Bare shell office space' },
      { value: 'co_working', label: 'Co-working office space' },
    ],
  },
  commercial_shop: {
    legend: 'What type of retail space is it?',
    options: [
      { value: 'shop', label: 'Commercial shop' },
      { value: 'showroom', label: 'Commercial showroom' },
    ],
  },
  plot: {
    legend: 'What kind of plot / land is it?',
    options: [
      { value: 'residential', label: 'Residential land / plot' },
      { value: 'commercial', label: 'Commercial / institutional land' },
      { value: 'agricultural', label: 'Agricultural / farm land' },
      { value: 'industrial', label: 'Industrial land / plot' },
    ],
  },
  warehouse: {
    legend: 'What kind of storage is it?',
    options: [
      { value: 'warehouse', label: 'Warehouse' },
      { value: 'cold_storage', label: 'Cold storage' },
    ],
  },
  industrial: {
    legend: 'What kind of industry is it?',
    options: [
      { value: 'factory', label: 'Factory' },
      { value: 'manufacturing', label: 'Manufacturing' },
      { value: 'industrial_building', label: 'Industrial building' },
      { value: 'industrial_shed', label: 'Industrial shed' },
    ],
  },
};

export const LOCATED_IN_OPTIONS = [
  { value: 'mall', label: 'Mall' },
  { value: 'commercial_project', label: 'Commercial project' },
  { value: 'residential_project', label: 'Residential project' },
  { value: 'retail_complex', label: 'Retail complex / building' },
  { value: 'high_street', label: 'Market / high street' },
  { value: 'other', label: 'Others' },
] as const;
