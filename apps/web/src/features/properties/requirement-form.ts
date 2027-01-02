import type {
  BuyerRequirementRequest,
  MyBuyerRequirement,
  UpdateBuyerRequirementRequest,
} from '@buybuild/contracts/types';
import { requirementTextProblem } from '@buybuild/contracts/contact-details';
import { FURNISHING_OPTIONS, POSSESSION_OPTIONS, SEARCH_BEDROOM_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { CATEGORIES, asksBedroomsFor, asksFurnishingFor } from '@buybuild/utils/listing-form/post-property';
import { budgetsFor, findBand, type BudgetBand } from '../../shared/lib/budget-bands';

/**
 * The "what you are looking for" form: its answers, what is wrong with them,
 * and the request they make. The API still checks everything; building the
 * request so it cannot break its own rules (ranges in order, possession only
 * when buying) just saves a round trip.
 */
export type Intent = BuyerRequirementRequest['intent'];
export type RequirementPropertyType = BuyerRequirementRequest['propertyTypes'][number];

/** The API keeps at most this many requirements open at once; reopening counts too. */
export const MAX_OPEN_REQUIREMENTS = 10;
export const MAX_PROPERTY_TYPES = 10;
export const MAX_LOCALITIES = 10;
export const NOTE_MAX = 1000;
export const MESSAGE_MAX = 1000;
export const LISTING_CODE_MAX = 40;
const AREA_MAX_SQFT = 10_000_000;
const SAVED_BAND = 'saved';

/** Every property type a requirement can name, with its words ("Other" says which kind). */
export const REQUIREMENT_TYPE_OPTIONS: ReadonlyArray<{ value: RequirementPropertyType; label: string }> =
  CATEGORIES.flatMap((category) =>
    category.types.map((type) => ({
      value: type.value as RequirementPropertyType,
      label: type.label === 'Other' ? `Other ${category.label.toLowerCase()}` : type.label,
    })),
  );

const TYPE_LABELS = new Map<string, string>(REQUIREMENT_TYPE_OPTIONS.map((type) => [type.value, type.label]));

export function typeLabel(value: string): string {
  return TYPE_LABELS.get(value) ?? value;
}

export interface RequirementDraft {
  intent: Intent | '';
  propertyTypes: RequirementPropertyType[];
  city: string;
  /** Comma-separated, as typed. */
  localities: string;
  /** A band id from budget-bands, or SAVED_BAND to keep a budget the bands do not name. */
  budgetBand: string;
  savedBudget: { minPaise?: number; maxPaise?: number } | null;
  /** Editing a requirement that has a budget: the API cannot clear one, so "all" is not offered. */
  isBudgetLocked: boolean;
  areaMin: string;
  areaMax: string;
  bedrooms: string[];
  furnishing: string[];
  possession: string;
  note: string;
  contactPreference: BuyerRequirementRequest['contactPreference'];
}

/** In-app is the default: sharing a phone number is something the buyer chooses. */
export const EMPTY_REQUIREMENT_DRAFT: RequirementDraft = {
  intent: '',
  propertyTypes: [],
  city: '',
  localities: '',
  budgetBand: 'all',
  savedBudget: null,
  isBudgetLocked: false,
  areaMin: '',
  areaMax: '',
  bedrooms: [],
  furnishing: [],
  possession: '',
  note: '',
  contactPreference: 'in_app',
};

export type RequirementErrors = Partial<Record<keyof RequirementDraft, string>>;

export function bandsFor(draft: Pick<RequirementDraft, 'intent' | 'savedBudget' | 'isBudgetLocked'>): BudgetBand[] {
  const bands = budgetsFor(draft.intent === 'rent').filter((band) => !(draft.isBudgetLocked && band.id === 'all'));
  const saved = draft.savedBudget;
  if (!saved) return bands;
  return [...bands, { id: SAVED_BAND, label: 'Keep my saved budget', minPricePaise: saved.minPaise, maxPricePaise: saved.maxPaise }];
}

/** Switching between buying and renting changes the bands, so the choice starts again; possession is a buying question. */
export function intentPatch(intent: Intent): Partial<RequirementDraft> {
  return { intent, budgetBand: 'all', savedBudget: null, isBudgetLocked: false, ...(intent === 'rent' ? { possession: '' } : {}) };
}

function splitLocalities(text: string): string[] {
  const seen = new Set<string>();
  for (const part of text.split(',')) {
    const place = part.trim();
    if (place) seen.add(place);
  }
  return [...seen];
}

function areaNumber(text: string): number | null {
  const digits = text.replace(/[,\s]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  return Number(digits);
}

function budgetOf(draft: RequirementDraft): { min?: number; max?: number } {
  const band = findBand(bandsFor(draft), draft.budgetBand);
  return { min: band.minPricePaise, max: band.maxPricePaise };
}

export function requirementErrors(draft: RequirementDraft, saved?: MyBuyerRequirement): RequirementErrors {
  const errors: RequirementErrors = {};
  if (!draft.intent) errors.intent = 'Choose whether you want to buy or rent.';
  if (draft.propertyTypes.length === 0) errors.propertyTypes = 'Choose at least one kind of property.';
  else if (draft.propertyTypes.length > MAX_PROPERTY_TYPES) errors.propertyTypes = `Choose up to ${MAX_PROPERTY_TYPES} kinds.`;
  const city = draft.city.trim();
  if (!city) errors.city = 'Tell us which city.';
  else if (city.length > 120) errors.city = 'The city name is too long.';
  else {
    const problem = requirementTextProblem('city', city);
    if (problem) errors.city = problem;
  }
  const places = splitLocalities(draft.localities);
  if (places.length > MAX_LOCALITIES) errors.localities = `Name up to ${MAX_LOCALITIES} localities.`;
  else if (places.some((place) => place.length > 160)) errors.localities = 'A locality name is too long.';
  else {
    // As typed too: a number split across two "localities" is still a number.
    const problem = requirementTextProblem('localities', draft.localities);
    if (problem) errors.localities = problem;
  }

  const min = draft.areaMin.trim() ? areaNumber(draft.areaMin) : undefined;
  const max = draft.areaMax.trim() ? areaNumber(draft.areaMax) : undefined;
  if (min === null || (min !== undefined && (min < 1 || min > AREA_MAX_SQFT))) errors.areaMin = 'Use a whole number of square feet, 1 or more.';
  if (max === null || (max !== undefined && (max < 1 || max > AREA_MAX_SQFT))) errors.areaMax = 'Use a whole number of square feet, 1 or more.';
  if (!errors.areaMin && !errors.areaMax && typeof min === 'number' && typeof max === 'number' && min > max) {
    errors.areaMax = 'The largest area is below the smallest.';
  }
  if (saved) {
    // The API has no way to take a saved bound or area away, so say so rather than quietly keeping it.
    const band = findBand(bandsFor(draft), draft.budgetBand);
    if (saved.budgetMaxPaise !== undefined && band.maxPricePaise === undefined) {
      errors.budgetBand = 'A saved top budget cannot be removed. Choose a range with an upper limit.';
    }
    if (saved.areaMinSqft !== undefined && !draft.areaMin.trim()) errors.areaMin = 'A saved area cannot be cleared. Enter a size.';
    if (saved.areaMaxSqft !== undefined && !draft.areaMax.trim()) errors.areaMax = 'A saved area cannot be cleared. Enter a size.';
  }
  if (draft.note.length > NOTE_MAX) errors.note = `Keep the note under ${NOTE_MAX} characters.`;
  return errors;
}

/** The comma-split places, the area bounds and the budget: the parts that are not copied as typed. */
function derived(draft: RequirementDraft) {
  const { min, max } = budgetOf(draft);
  return {
    localities: splitLocalities(draft.localities),
    budgetMinPaise: min,
    budgetMaxPaise: max,
    areaMinSqft: draft.areaMin.trim() ? (areaNumber(draft.areaMin) ?? undefined) : undefined,
    areaMaxSqft: draft.areaMax.trim() ? (areaNumber(draft.areaMax) ?? undefined) : undefined,
  };
}

/** The request for a draft with no errors. Empty answers are left out, not sent as blanks. */
export function toRequest(draft: RequirementDraft): BuyerRequirementRequest {
  const d = derived(draft);
  const note = draft.note.trim();
  // A kind picked earlier may have left answers in groups that are no longer shown.
  const rooms = asksBedroomsFor(draft.propertyTypes);
  return {
    intent: draft.intent as Intent,
    propertyTypes: draft.propertyTypes,
    city: draft.city.trim(),
    ...(d.localities.length ? { localities: d.localities } : {}),
    ...(d.budgetMinPaise !== undefined ? { budgetMinPaise: d.budgetMinPaise } : {}),
    ...(d.budgetMaxPaise !== undefined ? { budgetMaxPaise: d.budgetMaxPaise } : {}),
    ...(d.areaMinSqft !== undefined ? { areaMinSqft: d.areaMinSqft } : {}),
    ...(d.areaMaxSqft !== undefined ? { areaMaxSqft: d.areaMaxSqft } : {}),
    ...(rooms && draft.bedrooms.length ? { bedrooms: draft.bedrooms.map(Number) } : {}),
    ...(asksFurnishingFor(draft.propertyTypes) && draft.furnishing.length ? { furnishing: draft.furnishing as NonNullable<BuyerRequirementRequest['furnishing']> } : {}),
    ...(draft.intent === 'buy' && draft.possession
      ? { possession: draft.possession as NonNullable<BuyerRequirementRequest['possession']> }
      : {}),
    ...(note ? { note } : {}),
    contactPreference: draft.contactPreference,
  };
}

/** A saved requirement as the form shows it, to be edited. */
export function fromRequirement(saved: MyBuyerRequirement): RequirementDraft {
  const intent = saved.intent;
  const bands = budgetsFor(intent === 'rent');
  const match = bands.find((band) => band.minPricePaise === saved.budgetMinPaise && band.maxPricePaise === saved.budgetMaxPaise);
  const hasBudget = saved.budgetMinPaise !== undefined || saved.budgetMaxPaise !== undefined;
  return {
    intent,
    propertyTypes: [...saved.propertyTypes],
    city: saved.city,
    localities: saved.localities.join(', '),
    budgetBand: match ? match.id : hasBudget ? SAVED_BAND : 'all',
    savedBudget: !match && hasBudget ? { minPaise: saved.budgetMinPaise, maxPaise: saved.budgetMaxPaise } : null,
    isBudgetLocked: hasBudget,
    areaMin: saved.areaMinSqft === undefined ? '' : String(saved.areaMinSqft),
    areaMax: saved.areaMaxSqft === undefined ? '' : String(saved.areaMaxSqft),
    bedrooms: saved.bedrooms.map(String),
    furnishing: [...saved.furnishing],
    possession: saved.possession ?? '',
    note: saved.note ?? '',
    contactPreference: saved.contactPreference,
  };
}

const sameList = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((item) => b.includes(item));

/**
 * Only what changed. The API cannot clear a saved budget, area or possession
 * (those are not nullable): requirementErrors refuses an edit that would need
 * it, and switching to renting is how possession goes. Lists and the note can
 * be emptied.
 */
export function toPatch(draft: RequirementDraft, saved: MyBuyerRequirement): UpdateBuyerRequirementRequest {
  const next = toRequest(draft);
  const patch: UpdateBuyerRequirementRequest = {};
  if (next.intent !== saved.intent) patch.intent = next.intent;
  if (!sameList(next.propertyTypes, saved.propertyTypes)) patch.propertyTypes = next.propertyTypes;
  if (next.city !== saved.city) patch.city = next.city;
  const places = next.localities ?? [];
  if (places.join('\n') !== saved.localities.join('\n')) patch.localities = places;
  // A range with only a ceiling replaces a saved floor by zero, the lowest the API takes.
  const floor = next.budgetMinPaise ?? (saved.budgetMinPaise !== undefined && next.budgetMaxPaise !== undefined ? 0 : undefined);
  if (floor !== undefined && floor !== saved.budgetMinPaise) patch.budgetMinPaise = floor;
  if (next.budgetMaxPaise !== undefined && next.budgetMaxPaise !== saved.budgetMaxPaise) patch.budgetMaxPaise = next.budgetMaxPaise;
  if (next.areaMinSqft !== undefined && next.areaMinSqft !== saved.areaMinSqft) patch.areaMinSqft = next.areaMinSqft;
  if (next.areaMaxSqft !== undefined && next.areaMaxSqft !== saved.areaMaxSqft) patch.areaMaxSqft = next.areaMaxSqft;
  const bedrooms = next.bedrooms ?? [];
  if (!sameList(bedrooms, saved.bedrooms)) patch.bedrooms = bedrooms;
  const furnishing = next.furnishing ?? [];
  if (!sameList(furnishing, saved.furnishing)) patch.furnishing = furnishing;
  if (next.possession !== undefined && next.possession !== saved.possession) patch.possession = next.possession;
  if ((next.note ?? '') !== (saved.note ?? '')) patch.note = next.note ?? '';
  if (next.contactPreference !== saved.contactPreference) patch.contactPreference = next.contactPreference;
  return patch;
}

export { FURNISHING_OPTIONS, POSSESSION_OPTIONS, SEARCH_BEDROOM_OPTIONS };

/** "₹50 L – ₹1 Cr", "Up to ₹50 L", "₹2.5 Cr and above", or null when no budget was given. */
export function budgetText(
  min: number | undefined,
  max: number | undefined,
  format: (paise: number) => string,
  unit: string,
): string | null {
  if (min === undefined && max === undefined) return null;
  const suffix = unit ? ` ${unit}` : '';
  if (min !== undefined && max !== undefined) return `${format(min)} – ${format(max)}${suffix}`;
  if (max !== undefined) return `Up to ${format(max)}${suffix}`;
  return `${format(min as number)} and above${suffix}`;
}
