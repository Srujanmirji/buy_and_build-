import type { PublicListing, SubmitListingRequest } from '@buybuild/contracts/types';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { listed, type ListingFields } from './listing-request.ts';
import { amenityQuestions } from './amenities.ts';
import { oneOf, someOf } from './post-options.ts';
import { MONEY_ERROR, money, upTo } from './post-terms.ts';
import type { OwnerListingDraft, PgRoomDraft } from './post-property.ts';

/**
 * A PG's and a flatmate listing's own answers (onboarding PR 4b), and the
 * house rules every lived-in rental has. The server refuses a PG's details on
 * anything but a PG, a flatmate's room on anything but a flatmate listing and
 * house rules on a sale, a false or a 0 included (`assertKindDetails` in
 * listings.service.ts). So each is sent only where this draft still asks it.
 */
type Req = SubmitListingRequest;
type Answer = '' | 'yes' | 'no';
type Errors = Partial<Record<keyof OwnerListingDraft, string>>;
type Option<T extends string> = { value: T; label: string };

export type Meal = NonNullable<Req['weekendMeals']>[number];
export type FoodCharges = NonNullable<Req['foodCharges']>;
export type PgRentInclude = NonNullable<Req['pgRentIncludes']>[number];
export type CommonArea = NonNullable<Req['commonAreas']>[number];
export type PgService = NonNullable<Req['pgServices']>[number];
export type PgManagedBy = NonNullable<Req['pgManagedBy']>;
export type AllowedInHouse = NonNullable<Req['allowedInHouse']>[number];
export type FlatmateRoomType = NonNullable<Req['flatmateRoomType']>;
export type FlatmateRoomFeature = NonNullable<Req['flatmateRoomFeatures']>[number];
/** What a PG room has; its bath and AC are asked apart, since they define the kind of room. */
export type RoomFacility = Exclude<
  NonNullable<NonNullable<Req['pgRoomOptions']>[number]['facilities']>[number],
  'ac' | 'attached_bathroom'
>;

/** Numbers and money are held as typed, like the rest of the form. */
export interface LivingDraft {
  pgTotalBeds: string;
  weekendMeals: Meal[];
  foodCharges: FoodCharges | '';
  /** Rupees a month, when food is a fixed monthly charge. */
  foodCharge: string;
  pgRentIncludes: PgRentInclude[];
  moveInCharge: string;
  electricityCharge: string;
  /** A PG's notice and lock-in are in days; other rentals keep months. */
  pgNoticeDays: string;
  pgLockInDays: string;
  commonAreas: CommonArea[];
  pgServices: PgService[];
  pgManagedBy: PgManagedBy | '';
  isManagerOnSite: Answer;
  /** All five the API knows; the form toggles only smoking, drinking and parties. */
  allowedInHouse: AllowedInHouse[];
  flatmateRoomType: FlatmateRoomType | '';
  flatmateRoomFeatures: FlatmateRoomFeature[];
}

export const EMPTY_LIVING: LivingDraft = {
  pgTotalBeds: '',
  weekendMeals: [],
  foodCharges: '',
  foodCharge: '',
  pgRentIncludes: [],
  moveInCharge: '',
  electricityCharge: '',
  pgNoticeDays: '',
  pgLockInDays: '',
  commonAreas: [],
  pgServices: [],
  pgManagedBy: '',
  isManagerOnSite: '',
  allowedInHouse: [],
  flatmateRoomType: '',
  flatmateRoomFeatures: [],
};

export const WEEKEND_MEAL_OPTIONS: ReadonlyArray<Option<Meal>> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
];
export const FOOD_CHARGE_OPTIONS: ReadonlyArray<Option<FoodCharges>> = [
  { value: 'included', label: 'Included in rent' },
  { value: 'per_meal', label: 'Per meal' },
  { value: 'fixed_monthly', label: 'Fixed a month' },
];
export const PG_RENT_INCLUDES_OPTIONS: ReadonlyArray<Option<PgRentInclude>> = [
  { value: 'laundry', label: 'Laundry' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'water', label: 'Water' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'housekeeping', label: 'Housekeeping' },
  { value: 'dth', label: 'DTH / cable' },
];
export const COMMON_AREA_OPTIONS: ReadonlyArray<Option<CommonArea>> = [
  { value: 'living_room', label: 'Living room' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'dining_hall', label: 'Dining hall' },
  { value: 'study_room', label: 'Study room' },
  { value: 'breakout_room', label: 'Breakout room' },
];
export const PG_SERVICE_OPTIONS: ReadonlyArray<Option<PgService>> = [
  { value: 'laundry', label: 'Laundry' },
  { value: 'room_cleaning', label: 'Room cleaning' },
  { value: 'warden', label: 'Warden' },
];
export const MANAGED_BY_OPTIONS: ReadonlyArray<Option<PgManagedBy>> = [
  { value: 'landlord', label: 'The owner' },
  { value: 'caretaker', label: 'A caretaker' },
  { value: 'professional', label: 'A management company' },
];
export const ROOM_FACILITY_OPTIONS: ReadonlyArray<Option<RoomFacility>> = [
  { value: 'cupboard', label: 'Cupboard' },
  { value: 'tv', label: 'TV' },
  { value: 'bedding', label: 'Bedding' },
  { value: 'geyser', label: 'Geyser' },
  { value: 'attached_balcony', label: 'Attached balcony' },
  { value: 'study_table', label: 'Study table' },
];
/** Pets and visitors have their own questions (petsAllowed, guestsAllowed); these are the rest. */
export const ALSO_ALLOWED_OPTIONS: ReadonlyArray<Option<AllowedInHouse>> = [
  { value: 'smoking', label: 'Smoking' },
  { value: 'drinking', label: 'Drinking' },
  { value: 'party', label: 'Parties' },
];

const OFFERED = new Set<string>(ALSO_ALLOWED_OPTIONS.map((option) => option.value));

/** The "Also allowed" ticks shown: pets and visitors have their own questions. */
export function alsoAllowedTicks(draft: Pick<LivingDraft, 'allowedInHouse'>): AllowedInHouse[] {
  return draft.allowedInHouse.filter((value) => OFFERED.has(value));
}

/** New "Also allowed" ticks; any the listing holds that are asked elsewhere go back untouched. */
export function alsoAllowedPatch(draft: Pick<LivingDraft, 'allowedInHouse'>, values: readonly AllowedInHouse[]): Pick<LivingDraft, 'allowedInHouse'> {
  return { allowedInHouse: [...draft.allowedInHouse.filter((value) => !OFFERED.has(value)), ...values] };
}
const ALLOWED_IN_HOUSE: ReadonlyArray<Option<AllowedInHouse>> = [
  ...ALSO_ALLOWED_OPTIONS,
  { value: 'pets', label: 'Pets' },
  { value: 'visitors', label: 'Visitors' },
];
export const FLATMATE_ROOM_OPTIONS: ReadonlyArray<Option<FlatmateRoomType>> = [
  { value: 'private_room', label: 'Private room' },
  { value: 'shared_room', label: 'Shared room' },
];
export const FLATMATE_FEATURE_OPTIONS: ReadonlyArray<Option<FlatmateRoomFeature>> = [
  { value: 'attached_bathroom', label: 'Attached bathroom' },
  { value: 'ac', label: 'AC' },
  { value: 'balcony', label: 'Balcony' },
];

/** The whole-number questions and the range the contract takes for each. */
const RANGES = {
  pgTotalBeds: [1, 5000],
  pgNoticeDays: [0, 365],
  pgLockInDays: [0, 730],
} as const;
export const ROOM_BEDS_MAX = 500;
const DAYS_IN_MONTH = 30;

type Living = Pick<OwnerListingDraft, 'propertyType' | 'purpose' | 'category' | 'occupancy' | 'meals' | 'pgRentIncludes' | 'foodCharges'>;

/** Which of these questions this draft is asked. Fields, errors and the form all go by it. */
export function livingAsks(draft: Living) {
  const pg = draft.propertyType === 'pg';
  const rules = amenityQuestions(draft.propertyType, draft.purpose);
  const food = pg && draft.meals.length > 0;
  return {
    pg,
    weekendMeals: food,
    food,
    foodAmount: food && draft.foodCharges === 'fixed_monthly',
    electricityCharge: pg && !draft.pgRentIncludes.includes('electricity'),
    // The same rule `toFields` sends occupancy by.
    flatmates: draft.purpose === 'rent' && draft.category === 'residential' && draft.occupancy === 'flatmates',
    // A lived-in rental's rules section: homes for rent, flatmates included, and PGs.
    houseRules: rules.homeRules || (pg && rules.pgRules),
  };
}

const numberOf = (draft: LivingDraft, key: keyof typeof RANGES) => upTo(draft[key], RANGES[key][1], RANGES[key][0]);

/** A room's beds of its kind, 1–500, or nothing. */
export const roomBeds = (room: Pick<PgRoomDraft, 'totalBeds'>) => upTo(room.totalBeds, ROOM_BEDS_MAX, 1);

/** What is wrong with one room's beds, said on the room itself, or undefined. */
export const roomBedsProblem = (room: Pick<PgRoomDraft, 'totalBeds'>) =>
  room.totalBeds.trim() !== '' && roomBeds(room) === undefined ? `Enter 1 to ${ROOM_BEDS_MAX}, or leave it empty.` : undefined;

/** A room's facilities in the form's order, or nothing when none are ticked. */
export const roomFacilities = (room: Pick<PgRoomDraft, 'facilities'>) => listed(someOf(ROOM_FACILITY_OPTIONS, room.facilities));

/** The PG profile, flatmate room and house rules, as the API takes them. */
export function livingFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const ask = livingAsks(draft);
  const pg = <T>(value: T) => (ask.pg ? value : undefined);
  const flatmate = <T>(value: T) => (ask.flatmates ? value : undefined);
  return {
    pgTotalBeds: pg(numberOf(draft, 'pgTotalBeds')),
    weekendMeals: ask.weekendMeals ? someOf(WEEKEND_MEAL_OPTIONS, draft.weekendMeals) : undefined,
    commonAreas: pg(someOf(COMMON_AREA_OPTIONS, draft.commonAreas)),
    pgServices: pg(someOf(PG_SERVICE_OPTIONS, draft.pgServices)),
    pgManagedBy: pg(draft.pgManagedBy || undefined),
    isManagerOnSite: pg(draft.isManagerOnSite === '' ? undefined : draft.isManagerOnSite === 'yes'),
    pgNoticeDays: pg(numberOf(draft, 'pgNoticeDays')),
    pgLockInDays: pg(numberOf(draft, 'pgLockInDays')),
    flatmateRoomType: flatmate(draft.flatmateRoomType || undefined),
    flatmateRoomFeatures: flatmate(someOf(FLATMATE_FEATURE_OPTIONS, draft.flatmateRoomFeatures)),
    // Pets and visitors a listing already holds go back as they came.
    allowedInHouse: ask.houseRules ? someOf(ALLOWED_IN_HOUSE, draft.allowedInHouse) : undefined,
    ...livingPricingFields(draft),
  };
}

/** A PG's charges, from the price-and-terms step. */
function livingPricingFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const ask = livingAsks(draft);
  if (!ask.pg) return {};
  return {
    foodCharges: ask.food ? draft.foodCharges || undefined : undefined,
    foodChargePaise: ask.foodAmount ? money(draft.foodCharge) : undefined,
    pgRentIncludes: someOf(PG_RENT_INCLUDES_OPTIONS, draft.pgRentIncludes),
    moveInChargePaise: money(draft.moveInCharge),
    electricityChargePaise: ask.electricityCharge ? money(draft.electricityCharge) : undefined,
  };
}

/** What is wrong with a PG's profile on the details step. */
export function livingErrors(draft: OwnerListingDraft): Errors {
  if (!livingAsks(draft).pg) return {};
  const errors: Errors = {};
  if (draft.pgTotalBeds.trim() !== '' && numberOf(draft, 'pgTotalBeds') === undefined) {
    errors.pgTotalBeds = 'Enter a whole number from 1 to 5,000, or leave it empty.';
  }
  if (draft.pgRooms.some((room) => roomBedsProblem(room) !== undefined)) {
    errors.pgRooms = 'Enter the beds of each kind from 1 to 500, or leave it empty.';
  }
  return errors;
}

/** What is wrong with a PG's charges on the price-and-terms step. */
export function livingPricingErrors(draft: OwnerListingDraft): Errors {
  const ask = livingAsks(draft);
  if (!ask.pg) return {};
  const errors: Errors = {};
  const typedWrong = (text: string) => text.trim() !== '' && parseRupeesToPaise(text) === null;
  if (ask.foodAmount && typedWrong(draft.foodCharge)) errors.foodCharge = MONEY_ERROR;
  if (typedWrong(draft.moveInCharge)) errors.moveInCharge = MONEY_ERROR;
  if (ask.electricityCharge && typedWrong(draft.electricityCharge)) errors.electricityCharge = MONEY_ERROR;
  return errors;
}

/** What is wrong with a PG's notice and lock-in on the last step. */
export function livingAmenityErrors(draft: OwnerListingDraft): Errors {
  if (!livingAsks(draft).pg) return {};
  const errors: Errors = {};
  if (draft.pgNoticeDays.trim() !== '' && numberOf(draft, 'pgNoticeDays') === undefined) {
    errors.pgNoticeDays = 'Enter a notice of up to 365 days, or leave it empty.';
  }
  if (draft.pgLockInDays.trim() !== '' && numberOf(draft, 'pgLockInDays') === undefined) {
    errors.pgLockInDays = 'Enter a lock-in of up to 730 days, or leave it empty.';
  }
  return errors;
}

/** "Food included · Move-in ₹5,000", or the cheapest bed when nothing else is said. */
export function pgPricingSummary(draft: OwnerListingDraft): string[] {
  const ask = livingAsks(draft);
  const food = ask.food ? draft.foodCharges : '';
  const foodPaise = money(draft.foodCharge);
  const moveIn = money(draft.moveInCharge);
  const parts = [
    food === 'included'
      ? 'Food included'
      : food === 'per_meal'
        ? 'Food per meal'
        : food === 'fixed_monthly'
          ? foodPaise === undefined
            ? 'Food a month'
            : `Food ${formatINR(foodPaise)} a month`
          : '',
    moveIn === undefined ? '' : `Move-in ${formatINR(moveIn)}`,
  ].filter(Boolean);
  if (parts.length > 0) return parts;
  const rents = draft.pgRooms.flatMap((room) => {
    const paise = parseRupeesToPaise(room.rent);
    return paise === null ? [] : [paise];
  });
  return rents.length ? [`${formatINR(Math.min(...rents))} a bed`] : [];
}

/** "Private room in a 3 BHK"; '' unless a flatmate's room is said. */
export function flatmateSummary(draft: OwnerListingDraft, rooms: string): string {
  const ask = livingAsks(draft);
  const room = FLATMATE_ROOM_OPTIONS.find((option) => option.value === draft.flatmateRoomType)?.label;
  if (!ask.flatmates || !room) return '';
  return rooms ? `${room} in a ${rooms}` : room;
}

/** These answers from a draft saved in this browser, keeping only values this form offers. */
export function restoreLiving(saved: Record<string, unknown>): Partial<LivingDraft> {
  return {
    weekendMeals: someOf(WEEKEND_MEAL_OPTIONS, saved.weekendMeals),
    foodCharges: oneOf(FOOD_CHARGE_OPTIONS, saved.foodCharges),
    pgRentIncludes: someOf(PG_RENT_INCLUDES_OPTIONS, saved.pgRentIncludes),
    commonAreas: someOf(COMMON_AREA_OPTIONS, saved.commonAreas),
    pgServices: someOf(PG_SERVICE_OPTIONS, saved.pgServices),
    pgManagedBy: oneOf(MANAGED_BY_OPTIONS, saved.pgManagedBy),
    isManagerOnSite: saved.isManagerOnSite === 'yes' || saved.isManagerOnSite === 'no' ? saved.isManagerOnSite : '',
    allowedInHouse: someOf(ALLOWED_IN_HOUSE, saved.allowedInHouse),
    flatmateRoomType: oneOf(FLATMATE_ROOM_OPTIONS, saved.flatmateRoomType),
    flatmateRoomFeatures: someOf(FLATMATE_FEATURE_OPTIONS, saved.flatmateRoomFeatures),
  };
}

/** A saved room's beds and facilities, from this browser, keeping only what the form offers. */
export function restoreRoom(saved: Partial<Pick<PgRoomDraft, 'totalBeds' | 'facilities'>>): Pick<PgRoomDraft, 'totalBeds' | 'facilities'> {
  return {
    totalBeds: typeof saved.totalBeds === 'string' ? saved.totalBeds.replace(/\D/g, '').slice(0, 3) : '',
    facilities: someOf(ROOM_FACILITY_OPTIONS, saved.facilities),
  };
}

/** These answers from a saved server draft, as the form holds them. */
export function livingFromListing(l: PublicListing): LivingDraft {
  const text = (value: number | null | undefined) => (value == null ? '' : String(value));
  const rupees = (paise: number | null | undefined) => (paise == null ? '' : String(paise / 100));
  // A PG saved before notice and lock-in were in days said them in months; capped to what the days field takes.
  const days = (value: number | null | undefined, months: number | null | undefined, max: number) =>
    value != null ? String(value) : months != null ? String(Math.min(months * DAYS_IN_MONTH, max)) : '';
  const isPg = l.propertyType === 'pg';
  return {
    pgTotalBeds: text(l.pgTotalBeds),
    weekendMeals: l.weekendMeals ?? [],
    foodCharges: l.foodCharges ?? '',
    foodCharge: rupees(l.foodChargePaise),
    pgRentIncludes: l.pgRentIncludes ?? [],
    moveInCharge: rupees(l.moveInChargePaise),
    electricityCharge: rupees(l.electricityChargePaise),
    pgNoticeDays: isPg ? days(l.pgNoticeDays, l.noticeMonths, RANGES.pgNoticeDays[1]) : '',
    pgLockInDays: isPg ? days(l.pgLockInDays, l.lockInMonths, RANGES.pgLockInDays[1]) : '',
    commonAreas: l.commonAreas ?? [],
    pgServices: l.pgServices ?? [],
    pgManagedBy: l.pgManagedBy ?? '',
    isManagerOnSite: l.isManagerOnSite == null ? '' : l.isManagerOnSite ? 'yes' : 'no',
    allowedInHouse: l.allowedInHouse ?? [],
    flatmateRoomType: l.flatmateRoomType ?? '',
    flatmateRoomFeatures: l.flatmateRoomFeatures ?? [],
  };
}
