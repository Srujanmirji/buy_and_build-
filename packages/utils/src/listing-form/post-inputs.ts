import { bighaDefault, type AreaUnit } from './land-units.ts';
import { DEPOSIT_MONTHS, PRICE_INCLUDES_OPTIONS, RENT_OFFER_OPTIONS } from './post-options.ts';
import { hasCarParking } from './post-terms.ts';
import type { OwnerListingDraft } from './post-property.ts';

/**
 * The text filters, choices and small answer rules of the details and
 * price-and-terms steps, shared by the website's post page and the app's
 * posting wizard so the two ask the same questions the same way.
 */
type Draft = OwnerListingDraft;

/** Digits only, at most `max` of them. */
export const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

/** What a rupee field keeps as it is typed; post-terms' `money` parses it to paise. */
export const moneyText = (text: string) => text.replace(/[^\d,.]/g, '');

/** An area, a bigha's size or a road width as typed: digits, commas and a point. */
export const decimal = (text: string) => text.replace(/[^\d,.]/g, '');

/** A floor as typed: its number, or G for the ground floor. */
export const floorText = (text: string) => text.replace(/[^\dgG]/g, '').slice(0, 3);

const two = (part: string) => part.padStart(2, '0');

/**
 * A date as typed where there is no date picker. A whole one, day first as India writes it or year
 * first, becomes YYYY-MM-DD; `isCalendarDate` checks it is a real day. `before` is what the field
 * showed: while it is being deleted nothing is filled in, or a digit could never be taken out.
 */
export function dateText(text: string, before = ''): string {
  const typed = text.replace(/[/. ]/g, '-').replace(/[^\d-]/g, '').slice(0, 10);
  if (text.length < before.length) return typed;
  const dayFirst = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(typed);
  if (dayFirst) return `${dayFirst[3]}-${two(dayFirst[2] ?? '')}-${two(dayFirst[1] ?? '')}`;
  const yearFirst = /^(\d{4})-(\d{1,2})-(\d{2})$/.exec(typed);
  return yearFirst ? `${yearFirst[1]}-${two(yearFirst[2] ?? '')}-${yearFirst[3]}` : typed;
}

/** What that field shows: a whole date day first, anything else as typed. */
export const dateShown = (value: string) => value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3-$2-$1');

/** A time as typed where there is no time picker, whole ones as HH:MM: 1830, 18.30 and 9:30 are read too. `before` is as for `dateText`. */
export function timeText(text: string, before = ''): string {
  const typed = text.replace(/\./g, ':').replace(/[^\d:]/g, '').slice(0, 5);
  if (text.length < before.length) return typed;
  return typed.replace(/^(\d{2})(\d{2})$/, '$1:$2').replace(/^\d:\d{2}$/, '0$&');
}

/** A phone number as typed after +91: digits and spaces, as long as a spaced-out ten digits. */
export const phoneText = (text: string) => text.replace(/[^\d\s]/g, '').slice(0, 12);

/** A brokerage percent as typed; post-terms' `brokerageBp` checks it. */
export const brokerageText = (text: string) => text.replace(/[^\d.]/g, '').slice(0, 5);

/** A yearly percent as typed (expected return, rent increase): digits and a point. */
export const percentText = (text: string) => text.replace(/[^\d.]/g, '').slice(0, 6);

export const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

/** Furnishing and parking, asked of a home, commercial space and a PG alike. */
export const FURNISHING_OPTIONS = [
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'semi_furnished', label: 'Semi-furnished' },
  { value: 'fully_furnished', label: 'Fully furnished' },
] as const;

export const PARKING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'two_wheeler', label: 'Bike' },
  { value: 'four_wheeler', label: 'Car' },
  { value: 'both', label: 'Car and bike' },
] as const;

/** A home's bedrooms; '0' is a one-room kitchen. '9' is "9+": nine or more, stored as 9 (the contract allows 0-20). */
export const BEDROOM_OPTIONS = [
  { value: '0', label: '1 RK' },
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4', label: '4 BHK' },
  { value: '5', label: '5 BHK' },
  { value: '6', label: '6 BHK' },
  { value: '7', label: '7 BHK' },
  { value: '8', label: '8 BHK' },
  { value: '9', label: '9+ BHK' },
] as const;

/**
 * Bedrooms as search and buyer requirements count them: 0 is a 1 RK or studio
 * and 4 is four or more. Not BEDROOM_OPTIONS, which a listing says exactly (5+).
 */
export const SEARCH_BEDROOM_OPTIONS = [
  { value: '0', label: '1 RK' },
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4', label: '4+ BHK' },
] as const;

export const POSSESSION_OPTIONS = [
  { value: 'ready', label: 'Ready to move' },
  { value: 'under_construction', label: 'Under construction' },
] as const;

export const ROAD_WIDTH_UNIT_OPTIONS = [
  { value: 'ft', label: 'Feet' },
  { value: 'm', label: 'Metres' },
] as const;

export const MAINTENANCE_INCLUDED_OPTIONS = [
  { value: 'yes', label: 'Yes, included' },
  { value: 'no', label: 'No, extra' },
  { value: 'none', label: 'No maintenance' },
] as const;

type Ownership = Exclude<Draft['ownershipType'], ''>;

/** How the title is held, in the words the listing page shows it by too. */
export const OWNERSHIP_LABELS: Readonly<Record<Ownership, string>> = {
  freehold: 'Freehold',
  leasehold: 'Leasehold',
  cooperative_society: 'Co-operative society',
  power_of_attorney: 'Power of attorney',
};

export const OWNERSHIP_OPTIONS: ReadonlyArray<{ value: Ownership; label: string }> = (
  Object.keys(OWNERSHIP_LABELS) as Ownership[]
).map((value) => ({ value, label: OWNERSHIP_LABELS[value] }));

/** The deposit chips, in months of rent; the rupees typed stay the answer. */
export const DEPOSIT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = DEPOSIT_MONTHS.map((months) => ({
  value: String(months),
  label: months === 0 ? 'None' : months === 1 ? '1 month' : `${months} months`,
}));

/** A change of area unit; picking bigha fills in the usual size of one in the property's state. */
export function areaUnitPatch(draft: Pick<Draft, 'bighaSqft' | 'state'>, areaUnit: AreaUnit): Partial<Draft> {
  const usual = bighaDefault(draft.state);
  return areaUnit === 'bigha' && draft.bighaSqft === '' && usual !== undefined
    ? { areaUnit, bighaSqft: String(usual) }
    : { areaUnit };
}

/** All-inclusive and taxes-extra contradict each other: ticking one clears the other. */
export function allInclusivePatch(draft: Pick<Draft, 'isTaxExcluded'>, isAllInclusive: boolean): Partial<Draft> {
  return { isAllInclusive, isTaxExcluded: isAllInclusive ? false : draft.isTaxExcluded };
}

export function taxExcludedPatch(draft: Pick<Draft, 'isAllInclusive'>, isTaxExcluded: boolean): Partial<Draft> {
  return { isTaxExcluded, isAllInclusive: isTaxExcluded ? false : draft.isAllInclusive };
}

export const isAgentOrBuilder = (draft: Pick<Draft, 'role'>) => draft.role === 'agent' || draft.role === 'builder';

/** Which price-and-terms questions this draft is asked, and with which choices. */
export function pricingChoices(draft: Pick<Draft, 'category' | 'maintenanceIncluded' | 'parking' | 'role'>) {
  return {
    asksMaintenanceAmount: draft.category !== 'plot' && draft.maintenanceIncluded !== 'yes' && draft.maintenanceIncluded !== 'none',
    priceIncludesOptions: hasCarParking(draft)
      ? PRICE_INCLUDES_OPTIONS
      : PRICE_INCLUDES_OPTIONS.filter((option) => option.value !== 'car_parking'),
    // An owner never charges brokerage, so "No brokerage" says nothing coming from one.
    rentOfferOptions: isAgentOrBuilder(draft)
      ? RENT_OFFER_OPTIONS
      : RENT_OFFER_OPTIONS.filter((option) => option.value !== 'zero_brokerage'),
  };
}

/** India's offset from UTC; it keeps no daylight saving, so it never changes. */
const INDIA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * Today's date in India, as YYYY-MM-DD: the same on the server, in a browser
 * and on a phone anywhere, so "Available now" cannot read one way and save another.
 */
export function todayInIndia(now = new Date()): string {
  return new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}

/** A real day written YYYY-MM-DD, as a browser's date field gives it; 2026-02-30 is not one. */
export function isCalendarDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}
