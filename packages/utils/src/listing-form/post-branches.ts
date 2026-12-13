import type { PublicListing, SubmitListingRequest } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { COMMERCIAL_TYPES, listed, type ListingFields } from './listing-request.ts';
import { LAND_TYPES } from './listing-strength.ts';
import { oneOf, someOf } from './post-options.ts';
import { MONEY_ERROR, conditionOptions, money, upTo } from './post-terms.ts';
import type { OwnerListingDraft } from './post-property.ts';

/**
 * The commercial, land and lease answers (onboarding PR 4a). The server
 * refuses any of them given for the wrong kind or purpose, and a false or a 0
 * counts as given (`assertKindDetails` in listings.service.ts). So each is
 * sent only where this draft's type and purpose still ask it: an answer left
 * over from before the poster changed the type stays in the draft, unsent.
 */
type Req = SubmitListingRequest;
type Answer = '' | 'yes' | 'no';
type Errors = Partial<Record<keyof OwnerListingDraft, string>>;
type Option<T extends string> = { value: T; label: string };

export type BuildingType = NonNullable<Req['buildingType']>;
export type ZoneType = NonNullable<Req['zoneType']>;
export type LocationHub = NonNullable<Req['locationHub']>;
export type Pantry = NonNullable<Req['pantry']>;
export type LocatedNear = NonNullable<Req['locatedNear']>[number];
export type ConstructionType = NonNullable<Req['constructionTypes']>[number];
export type Electricity = NonNullable<Req['electricityConnection']>;
export type Sewage = NonNullable<Req['sewage']>;

/** Numbers are held as typed, like the rest of the form; each parsed only when sent. */
export interface BranchDraft {
  buildingType: BuildingType | '';
  zoneType: ZoneType | '';
  locationHub: LocationHub | '';
  seatsMin: string;
  seatsMax: string;
  cabins: string;
  meetingRooms: string;
  willModifyInteriors: Answer;
  hasFireNoc: Answer;
  hasOccupancyCertificate: Answer;
  pantry: Pantry | '';
  privateWashrooms: string;
  sharedWashrooms: string;
  passengerLifts: string;
  serviceLifts: string;
  staircases: string;
  entranceWidthFt: string;
  locatedNear: LocatedNear[];
  isCornerProperty: Answer;
  isMainRoadFacing: Answer;
  ceilingHeightFt: string;
  /** Free tags: suggestions and the poster's own, de-duplicated. */
  idealFor: string[];
  currentBusiness: string[];
  /** Whole feet, even when the land's area is typed in sq yd. */
  plotLength: string;
  plotBreadth: string;
  floorsAllowed: string;
  /** Not sent: it only decides whether constructionTypes is. */
  hasConstruction: Answer;
  constructionTypes: ConstructionType[];
  electricityConnection: Electricity | '';
  sewage: Sewage | '';
  /** A sale of commercial space or land that has a tenant now. */
  isPreLeased: Answer;
  currentLeaseRent: string;
  leaseYearsRemaining: string;
  /** Percent a year, as typed; sent as basis points. */
  expectedRoi: string;
  isDepositNegotiable: boolean;
  leaseDuration: string;
  rentEscalation: string;
  isDgUpsIncluded: Answer;
}

export const EMPTY_BRANCHES: BranchDraft = {
  buildingType: '',
  zoneType: '',
  locationHub: '',
  seatsMin: '',
  seatsMax: '',
  cabins: '',
  meetingRooms: '',
  willModifyInteriors: '',
  hasFireNoc: '',
  hasOccupancyCertificate: '',
  pantry: '',
  privateWashrooms: '',
  sharedWashrooms: '',
  passengerLifts: '',
  serviceLifts: '',
  staircases: '',
  entranceWidthFt: '',
  locatedNear: [],
  isCornerProperty: '',
  isMainRoadFacing: '',
  ceilingHeightFt: '',
  idealFor: [],
  currentBusiness: [],
  plotLength: '',
  plotBreadth: '',
  floorsAllowed: '',
  hasConstruction: '',
  constructionTypes: [],
  electricityConnection: '',
  sewage: '',
  isPreLeased: '',
  currentLeaseRent: '',
  leaseYearsRemaining: '',
  expectedRoi: '',
  isDepositNegotiable: false,
  leaseDuration: '',
  rentEscalation: '',
  isDgUpsIncluded: '',
};

export const BUILDING_TYPE_OPTIONS: ReadonlyArray<Option<BuildingType>> = [
  { value: 'independent_house', label: 'Independent house' },
  { value: 'business_park', label: 'Business park' },
  { value: 'mall', label: 'Mall' },
  { value: 'standalone_building', label: 'Standalone building' },
  { value: 'independent_shop', label: 'Independent shop' },
];
export const ZONE_OPTIONS: ReadonlyArray<Option<ZoneType>> = [
  { value: 'commercial', label: 'Commercial' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'residential', label: 'Residential' },
  { value: 'special_economic_zone', label: 'Special economic zone' },
  { value: 'open_spaces', label: 'Open spaces' },
  { value: 'agricultural', label: 'Agricultural zone' },
  { value: 'transport_communication', label: 'Transport and communication' },
  { value: 'public_utilities', label: 'Public utilities' },
  { value: 'other', label: 'Other' },
];
export const HUB_OPTIONS: ReadonlyArray<Option<LocationHub>> = [
  { value: 'it_park', label: 'IT park' },
  { value: 'business_park', label: 'Business park' },
  { value: 'other', label: 'Other' },
];
export const PANTRY_OPTIONS: ReadonlyArray<Option<Pantry>> = [
  { value: 'dry', label: 'Dry pantry' },
  { value: 'wet', label: 'Wet pantry' },
  { value: 'none', label: 'No pantry' },
];
export const LOCATED_NEAR_OPTIONS: ReadonlyArray<Option<LocatedNear>> = [
  { value: 'entrance', label: 'Entrance' },
  { value: 'elevator', label: 'Lift' },
  { value: 'stairs', label: 'Stairs' },
];
export const CONSTRUCTION_OPTIONS: ReadonlyArray<Option<ConstructionType>> = [
  { value: 'shed', label: 'Shed' },
  { value: 'rooms', label: 'Room(s)' },
  { value: 'washroom', label: 'Washroom' },
  { value: 'other', label: 'Other' },
];
export const ELECTRICITY_OPTIONS: ReadonlyArray<Option<Electricity>> = [
  { value: 'board', label: 'Electricity board' },
  { value: 'solar', label: 'Solar' },
  { value: 'both', label: 'Both' },
  { value: 'none', label: 'None' },
];
export const SEWAGE_OPTIONS: ReadonlyArray<Option<Sewage>> = [
  { value: 'open', label: 'Open drain' },
  { value: 'underground', label: 'Underground' },
  { value: 'none', label: 'None' },
];
export const IDEAL_FOR_SUGGESTIONS: readonly string[] = [
  'Office',
  'Clinic',
  'Coaching centre',
  'Storage',
  'Bank',
  'Studio',
  'Gym',
  'Cloud kitchen',
  'Showroom',
  'Retail',
  'Restaurant',
  'ATM',
];
export const CURRENT_BUSINESS_SUGGESTIONS: readonly string[] = [
  'Office',
  'Restaurant or cafe',
  'Salon or spa',
  'Store or showroom',
  'Cloud kitchen',
  'Warehouse',
  'Clinic',
];

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 60;
export const MAX_LOCK_IN_MONTHS = 120;

/** Which of these questions this draft is asked. Fields, errors and the form all go by it. */
export function branchAsks(draft: OwnerListingDraft) {
  const type = draft.propertyType;
  const isCommercial = COMMERCIAL_TYPES.has(type);
  const isLand = LAND_TYPES.has(type);
  const isSale = draft.purpose === 'sale';
  const is = (...types: string[]) => types.includes(type);
  const condition = conditionOptions(draft).find((option) => option.value === draft.currentCondition)?.value;
  return {
    commercial: isCommercial,
    office: is('commercial_office'),
    shop: is('commercial_shop'),
    zone: is('commercial_office', 'warehouse', 'industrial', 'other_commercial'),
    pantry: is('commercial_office', 'commercial_shop', 'other_commercial'),
    ceiling: is('commercial_shop', 'warehouse', 'industrial'),
    currentBusiness: isCommercial && (condition === 'rented' || condition === 'own_business'),
    land: isLand,
    floorsAllowed: is('plot'),
    preLease: isSale && (isCommercial || isLand),
    roi: isSale && isCommercial,
    commercialRent: !isSale && isCommercial,
  };
}

/** "Independent shop" is a shop's building; the others are any commercial space's. */
export function buildingTypeOptions(type: OwnerListingDraft['propertyType']): ReadonlyArray<Option<BuildingType>> {
  return type === 'commercial_shop'
    ? BUILDING_TYPE_OPTIONS
    : BUILDING_TYPE_OPTIONS.filter((option) => option.value !== 'independent_shop');
}

/** The whole-number questions and the range the contract takes for each. */
const RANGES = {
  seatsMin: [0, 10_000],
  seatsMax: [0, 10_000],
  cabins: [0, 500],
  meetingRooms: [0, 500],
  privateWashrooms: [0, 100],
  sharedWashrooms: [0, 100],
  passengerLifts: [0, 50],
  serviceLifts: [0, 50],
  staircases: [0, 50],
  entranceWidthFt: [1, 500],
  ceilingHeightFt: [1, 200],
  plotLength: [1, 100_000],
  plotBreadth: [1, 100_000],
  floorsAllowed: [0, 200],
  leaseYearsRemaining: [0, 99],
  leaseDuration: [1, 99],
} as const satisfies Partial<Record<keyof BranchDraft, readonly [number, number]>>;
type NumberKey = keyof typeof RANGES;

const numberOf = (draft: BranchDraft, key: NumberKey) => upTo(draft[key], RANGES[key][1], RANGES[key][0]);
const yesNo = (answer: Answer) => (answer === '' ? undefined : answer === 'yes');

/** "7.5" (percent) → 750 basis points. Undefined when blank, null when not 0–`maxPercent` with two decimals at most. */
export function percentBp(text: string, maxPercent: number): number | undefined | null {
  const typed = text.trim();
  if (typed === '') return undefined;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(typed)) return null;
  const bp = Math.round(Number(typed) * 100);
  return bp <= maxPercent * 100 ? bp : null;
}

/** Trimmed, 1–60 characters, each once whatever its case, 20 at most. */
export function cleanTags(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const tags = values
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim().replace(/\s+/g, ' '))
    .filter((tag) => tag !== '' && tag.length <= MAX_TAG_LENGTH);
  return tags
    .filter((tag, index) => tags.findIndex((other) => other.toLowerCase() === tag.toLowerCase()) === index)
    .slice(0, MAX_TAGS);
}

/** A tag as the suggestion it is, whatever its case: "office" from a server draft ticks "Office". */
export function tagSuggestion(suggestions: readonly string[], tag: string): string | undefined {
  const wanted = tag.trim().toLowerCase();
  return suggestions.find((option) => option.toLowerCase() === wanted);
}

/**
 * A tag question as the form shows it: every tag, a suggestion in its own
 * spelling; which are the poster's own; and, at the limit, what to say.
 */
export function tagView(values: readonly string[], suggestions: readonly string[]) {
  const shown = values.map((tag) => tagSuggestion(suggestions, tag) ?? tag);
  const isFull = values.length >= MAX_TAGS;
  return {
    shown,
    custom: shown.filter((tag) => !suggestions.includes(tag)),
    isFull,
    limit: isFull ? `Up to ${MAX_TAGS}. Remove one to add another.` : undefined,
  };
}

/**
 * The tags after the suggestions ticked became `ticked`, as the website's
 * checkboxes do it: a new tick goes at the end (so at the limit it is the one
 * dropped, never the poster's own), and an untick keeps the order.
 */
export function withTickedTags(values: readonly string[], suggestions: readonly string[], ticked: readonly string[]): string[] {
  const { shown } = tagView(values, suggestions);
  const added = ticked.find((tag) => !shown.includes(tag));
  if (added !== undefined) return cleanTags([...shown, added]);
  return shown.filter((tag) => !suggestions.includes(tag) || ticked.includes(tag));
}

/** The tags with one typed in added; typing a suggestion ticks it, in its own spelling. Unchanged when blank or full. */
export function withTypedTag(values: readonly string[], suggestions: readonly string[], typed: string): string[] {
  const { shown, isFull } = tagView(values, suggestions);
  if (isFull || typed.trim() === '') return shown;
  return cleanTags([...shown, tagSuggestion(suggestions, typed) ?? typed]);
}

/** What a commercial space is like, from the details step. */
export function commercialFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const ask = branchAsks(draft);
  if (!ask.commercial) return {};
  const office = <T>(value: T) => (ask.office ? value : undefined);
  const shop = <T>(value: T) => (ask.shop ? value : undefined);
  const seatsMin = numberOf(draft, 'seatsMin');
  const seatsMax = numberOf(draft, 'seatsMax');
  return {
    buildingType: oneOf(buildingTypeOptions(draft.propertyType), draft.buildingType) || undefined,
    zoneType: ask.zone ? draft.zoneType || undefined : undefined,
    locationHub: office(draft.locationHub || undefined),
    seatsMin: office(seatsMin),
    // A range that runs backwards is not one; the step says so before it is sent.
    seatsMax: office(seatsMax !== undefined && (seatsMin === undefined || seatsMax >= seatsMin) ? seatsMax : undefined),
    cabins: office(numberOf(draft, 'cabins')),
    meetingRooms: office(numberOf(draft, 'meetingRooms')),
    willModifyInteriors: office(yesNo(draft.willModifyInteriors)),
    hasFireNoc: office(yesNo(draft.hasFireNoc)),
    hasOccupancyCertificate: office(yesNo(draft.hasOccupancyCertificate)),
    pantry: ask.pantry ? draft.pantry || undefined : undefined,
    privateWashrooms: numberOf(draft, 'privateWashrooms'),
    sharedWashrooms: numberOf(draft, 'sharedWashrooms'),
    passengerLifts: numberOf(draft, 'passengerLifts'),
    serviceLifts: numberOf(draft, 'serviceLifts'),
    staircases: numberOf(draft, 'staircases'),
    entranceWidthFt: shop(numberOf(draft, 'entranceWidthFt')),
    locatedNear: shop(listed(someOf(LOCATED_NEAR_OPTIONS, draft.locatedNear))),
    isCornerProperty: shop(yesNo(draft.isCornerProperty)),
    isMainRoadFacing: shop(yesNo(draft.isMainRoadFacing)),
    ceilingHeightFt: ask.ceiling ? numberOf(draft, 'ceilingHeightFt') : undefined,
    idealFor: listed(cleanTags(draft.idealFor)),
    currentBusiness: ask.currentBusiness ? listed(cleanTags(draft.currentBusiness)) : undefined,
  };
}

/** What a plot or farm land is like, from the details step. */
export function plotFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const ask = branchAsks(draft);
  if (!ask.land) return {};
  return {
    plotLengthFt: numberOf(draft, 'plotLength'),
    plotBreadthFt: numberOf(draft, 'plotBreadth'),
    floorsAllowed: ask.floorsAllowed ? numberOf(draft, 'floorsAllowed') : undefined,
    constructionTypes:
      draft.hasConstruction === 'yes' ? listed(someOf(CONSTRUCTION_OPTIONS, draft.constructionTypes)) : undefined,
    electricityConnection: draft.electricityConnection || undefined,
    sewage: draft.sewage || undefined,
  };
}

/** A tenant already paying, or the return a buyer can expect; a commercial lease's terms. */
export function commercialPricingFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const ask = branchAsks(draft);
  const preLeased = ask.preLease ? yesNo(draft.isPreLeased) : undefined;
  const rent = <T>(value: T) => (ask.commercialRent ? value : undefined);
  return {
    isPreLeased: preLeased,
    currentLeaseRentPaise: preLeased === true ? money(draft.currentLeaseRent) : undefined,
    leaseYearsRemaining: preLeased === true ? numberOf(draft, 'leaseYearsRemaining') : undefined,
    expectedRoiBp: preLeased === false && ask.roi ? (percentBp(draft.expectedRoi, 20) ?? undefined) : undefined,
    // Ticked or not said: the server stores only a deposit that is negotiable.
    isDepositNegotiable: rent(draft.isDepositNegotiable || undefined),
    leaseDurationYears: rent(numberOf(draft, 'leaseDuration')),
    rentEscalationBp: rent(percentBp(draft.rentEscalation, 100) ?? undefined),
    isDgUpsIncluded: rent(yesNo(draft.isDgUpsIncluded)),
  };
}

/** Errors for typed numbers outside their range; blank is fine, all of these are optional. */
function rangeErrors(draft: BranchDraft, keys: readonly NumberKey[]): Errors {
  const errors: Errors = {};
  for (const key of keys) {
    const [min, max] = RANGES[key];
    if (draft[key].trim() !== '' && numberOf(draft, key) === undefined) {
      errors[key] = `Enter a whole number from ${min} to ${max.toLocaleString('en-IN')}, or leave it empty.`;
    }
  }
  return errors;
}

/** What is wrong with the commercial or land answers on the details step. */
export function branchErrors(draft: OwnerListingDraft): Errors {
  const ask = branchAsks(draft);
  const keys: NumberKey[] = [
    ...(ask.office ? (['seatsMin', 'seatsMax', 'cabins', 'meetingRooms'] as const) : []),
    ...(ask.commercial
      ? (['privateWashrooms', 'sharedWashrooms', 'passengerLifts', 'serviceLifts', 'staircases'] as const)
      : []),
    ...(ask.shop ? (['entranceWidthFt'] as const) : []),
    ...(ask.ceiling ? (['ceilingHeightFt'] as const) : []),
    ...(ask.land ? (['plotLength', 'plotBreadth'] as const) : []),
    ...(ask.floorsAllowed ? (['floorsAllowed'] as const) : []),
  ];
  const errors = rangeErrors(draft, keys);
  const seatsMin = numberOf(draft, 'seatsMin');
  const seatsMax = numberOf(draft, 'seatsMax');
  if (ask.office && seatsMin !== undefined && seatsMax !== undefined && seatsMax < seatsMin) {
    errors.seatsMax = 'Enter at least as many seats as in "Seats, from".';
  }
  return errors;
}

/** What is wrong with the lease and return answers on the price-and-terms step. */
export function branchPricingErrors(draft: OwnerListingDraft): Errors {
  const ask = branchAsks(draft);
  const preLeased = ask.preLease && draft.isPreLeased === 'yes';
  const errors = rangeErrors(draft, [
    ...(preLeased ? (['leaseYearsRemaining'] as const) : []),
    ...(ask.commercialRent ? (['leaseDuration'] as const) : []),
  ]);
  if (preLeased && draft.currentLeaseRent.trim() !== '' && parseRupeesToPaise(draft.currentLeaseRent) === null) {
    errors.currentLeaseRent = MONEY_ERROR;
  }
  if (ask.roi && draft.isPreLeased === 'no' && percentBp(draft.expectedRoi, 20) === null) {
    errors.expectedRoi = 'Enter a return between 0 and 20% a year.';
  }
  if (ask.commercialRent && percentBp(draft.rentEscalation, 100) === null) {
    errors.rentEscalation = 'Enter a yearly increase between 0 and 100%.';
  }
  return errors;
}

/** "40 seats", "30 × 40 ft": the one fact the details step summary adds for these kinds. */
export function branchSummary(draft: OwnerListingDraft): string {
  const ask = branchAsks(draft);
  if (ask.office) {
    const min = numberOf(draft, 'seatsMin');
    const max = numberOf(draft, 'seatsMax');
    if (min !== undefined && max !== undefined && max > min) return `${min}–${max} seats`;
    const seats = min ?? max;
    return seats === undefined ? '' : `${seats.toLocaleString('en-IN')} seats`;
  }
  const area = plotSidesSqft(draft);
  return ask.land && area !== undefined ? `${draft.plotLength} × ${draft.plotBreadth} ft` : '';
}

/** Length × breadth in sq ft, once both are valid. */
export function plotSidesSqft(draft: BranchDraft): number | undefined {
  const length = numberOf(draft, 'plotLength');
  const breadth = numberOf(draft, 'plotBreadth');
  return length !== undefined && breadth !== undefined ? length * breadth : undefined;
}

/** These answers from a draft saved in this browser, keeping only values this form offers. */
export function restoreBranches(saved: Record<string, unknown>): Partial<BranchDraft> {
  const answer = (value: unknown): Answer => (value === 'yes' || value === 'no' ? value : '');
  return {
    buildingType: oneOf(BUILDING_TYPE_OPTIONS, saved.buildingType),
    zoneType: oneOf(ZONE_OPTIONS, saved.zoneType),
    locationHub: oneOf(HUB_OPTIONS, saved.locationHub),
    pantry: oneOf(PANTRY_OPTIONS, saved.pantry),
    electricityConnection: oneOf(ELECTRICITY_OPTIONS, saved.electricityConnection),
    sewage: oneOf(SEWAGE_OPTIONS, saved.sewage),
    locatedNear: someOf(LOCATED_NEAR_OPTIONS, saved.locatedNear),
    constructionTypes: someOf(CONSTRUCTION_OPTIONS, saved.constructionTypes),
    idealFor: cleanTags(saved.idealFor),
    currentBusiness: cleanTags(saved.currentBusiness),
    willModifyInteriors: answer(saved.willModifyInteriors),
    hasFireNoc: answer(saved.hasFireNoc),
    hasOccupancyCertificate: answer(saved.hasOccupancyCertificate),
    isCornerProperty: answer(saved.isCornerProperty),
    isMainRoadFacing: answer(saved.isMainRoadFacing),
    hasConstruction: answer(saved.hasConstruction),
    isPreLeased: answer(saved.isPreLeased),
    isDgUpsIncluded: answer(saved.isDgUpsIncluded),
  };
}

/** These answers from a saved server draft, as the form holds them. */
export function branchesFromListing(l: PublicListing): BranchDraft {
  const text = (value: number | null | undefined) => (value == null ? '' : String(value));
  const answer = (value: boolean | null | undefined): Answer => (value == null ? '' : value ? 'yes' : 'no');
  // 750 → "7.5": no trailing zeros, the way it was typed.
  const percent = (bp: number | null | undefined) => (bp == null ? '' : String(bp / 100));
  const constructionTypes = l.constructionTypes ?? [];
  return {
    buildingType: l.buildingType ?? '',
    zoneType: l.zoneType ?? '',
    locationHub: l.locationHub ?? '',
    seatsMin: text(l.seatsMin),
    seatsMax: text(l.seatsMax),
    cabins: text(l.cabins),
    meetingRooms: text(l.meetingRooms),
    willModifyInteriors: answer(l.willModifyInteriors),
    hasFireNoc: answer(l.hasFireNoc),
    hasOccupancyCertificate: answer(l.hasOccupancyCertificate),
    pantry: l.pantry ?? '',
    privateWashrooms: text(l.privateWashrooms),
    sharedWashrooms: text(l.sharedWashrooms),
    passengerLifts: text(l.passengerLifts),
    serviceLifts: text(l.serviceLifts),
    staircases: text(l.staircases),
    entranceWidthFt: text(l.entranceWidthFt),
    locatedNear: l.locatedNear ?? [],
    isCornerProperty: answer(l.isCornerProperty),
    isMainRoadFacing: answer(l.isMainRoadFacing),
    ceilingHeightFt: text(l.ceilingHeightFt),
    idealFor: l.idealFor ?? [],
    currentBusiness: l.currentBusiness ?? [],
    plotLength: text(l.plotLengthFt),
    plotBreadth: text(l.plotBreadthFt),
    floorsAllowed: text(l.floorsAllowed),
    hasConstruction: constructionTypes.length > 0 ? 'yes' : '',
    constructionTypes,
    electricityConnection: l.electricityConnection ?? '',
    sewage: l.sewage ?? '',
    isPreLeased: answer(l.isPreLeased),
    currentLeaseRent: l.currentLeaseRentPaise == null ? '' : String(l.currentLeaseRentPaise / 100),
    leaseYearsRemaining: text(l.leaseYearsRemaining),
    expectedRoi: percent(l.expectedRoiBp),
    isDepositNegotiable: l.isDepositNegotiable === true,
    leaseDuration: text(l.leaseDurationYears),
    rentEscalation: percent(l.rentEscalationBp),
    isDgUpsIncluded: answer(l.isDgUpsIncluded),
  };
}
