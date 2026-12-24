import { amenityGroups, groupTicks } from '@buybuild/utils/listing-form/amenities';
import { PARKING_OPTIONS, isCalendarDate } from '@buybuild/utils/listing-form/post-inputs';
import { PRICE_DISPLAY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { asksCarSpaces } from '@buybuild/utils/listing-form/post-terms';
import {
  CATEGORIES,
  PG_FOR_OPTIONS,
  TRANSACTION_OPTIONS,
  givenAreaSqft,
  stepSummary,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import type { DraftStep } from './draftFlow.ts';

/** The short answers the posting steps show in a row, a stepper or the review. Pure, so they are tested without a phone. */

interface Option<T extends string = string> {
  value: T;
  label: string;
}

export const labelOf = (options: readonly Option[], value: string): string => options.find((option) => option.value === value)?.label ?? '';

/** "Sale deed", or "Sale deed + 2 more". */
export function labelsOf(options: readonly Option[], values: readonly string[]): string {
  const [first, ...rest] = options.filter((option) => values.includes(option.value));
  if (!first) return '';
  return rest.length === 0 ? first.label : `${first.label} + ${rest.length} more`;
}

/** The options as the design orders them; any it does not draw follow in their own order. */
export function inOrder<T extends string>(options: readonly Option<T>[], first: readonly string[]): Option<T>[] {
  const drawn = first.flatMap((value) => options.filter((option) => option.value === value));
  return [...drawn, ...options.filter((option) => !first.includes(option.value))];
}

/** "Added" once any of these questions has an answer. */
export function addedValue(draft: OwnerListingDraft, keys: readonly (keyof OwnerListingDraft)[]): string {
  const isAnswered = keys.some((key) => {
    const value = draft[key];
    return Array.isArray(value) ? value.length > 0 : typeof value === 'string' ? value.trim() !== '' : value === true;
  });
  return isAnswered ? 'Added' : '';
}

/** "2 cars" once the spaces are counted, otherwise what kind of parking it is. */
export function parkingValue(draft: Pick<OwnerListingDraft, 'parking' | 'coveredParking' | 'openParking'>): string {
  const cars = asksCarSpaces(draft) ? Number(draft.coveredParking || 0) + Number(draft.openParking || 0) : 0;
  if (cars > 0) return cars === 1 ? '1 car' : `${cars} cars`;
  return labelOf(PARKING_OPTIONS, draft.parking);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Now", "15 Jan 2027", or what was typed while it is not a date yet. Both dates are YYYY-MM-DD. */
export function availableValue(date: string, today: string): string {
  if (!isCalendarDate(date)) return date;
  if (date <= today) return 'Now';
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

export function yearsValue(years: string): string {
  if (years === '') return '';
  const count = Number(years);
  return count === 0 ? 'New' : count === 1 ? '1 year' : `${count} years`;
}

/** What the big field and the stepper can read: a typed "2,850" without its commas. */
export const plainNumber = (text: string): string => text.replace(/,/g, '');

/** No answer yet, below 0 so a stepper can count up from it. */
export const NOT_COUNTED = -1;
export const countOf = (text: string): number => (text === '' ? NOT_COUNTED : Number(text));

/** The answer after a stepper moved: the first tap on + says 1, and going below 0 takes the answer away. */
export function countText(before: string, next: number): string {
  if (next < 0) return '';
  return before === '' ? '1' : String(next);
}

/** Bedrooms are counted as the shared options are: 0 is a 1 RK, and 9 is nine or more. */
export function bedroomsShown(bedrooms: string): string {
  return bedrooms === '0' ? '1 RK' : bedrooms === '9' ? '9+' : bedrooms;
}

/** Facts as one sentence: "Villa, for sale, resale". A short form in capitals ("BHK") keeps them. */
const asPhrase = (parts: readonly string[]): string =>
  parts
    .filter(Boolean)
    .map((part, index) => (index > 0 && /^[A-Z][a-z]/.test(part) ? part.charAt(0).toLowerCase() + part.slice(1) : part))
    .join(', ');

/** The shared summary's facts, apart. */
const summaryParts = (step: DraftStep, draft: OwnerListingDraft): string[] => stepSummary(step, draft).split(' · ');

/** A finished step in one line, as the review draws it. */
export function reviewLine(step: DraftStep, draft: OwnerListingDraft): string {
  if (step === 'basics') return asPhrase(basicsParts(draft));
  if (step === 'pricing') return asPhrase(pricingParts(draft));
  if (step === 'amenities') return asPhrase(amenityLabels(draft));
  if (step === 'details') return asPhrase(summaryParts(step, draft));
  // A title is the owner's own words; a place keeps its capitals.
  return step === 'location' ? summaryParts(step, draft).join(', ') : stepSummary(step, draft);
}

function basicsParts(draft: OwnerListingDraft): string[] {
  const type = labelOf(CATEGORIES.flatMap((category) => category.types), draft.propertyType);
  const isSale = draft.purpose === 'sale';
  return [type, isSale ? 'For sale' : 'For rent', isSale ? labelOf(TRANSACTION_OPTIONS, draft.transactionType) : ''];
}

/** The shared line names only a negotiable or a starting price; the design names every way it is shown. */
function pricingParts(draft: OwnerListingDraft): string[] {
  const parts = summaryParts('pricing', draft);
  const isUnsaid = draft.purpose === 'sale' && (draft.priceDisplay === 'fixed' || draft.priceDisplay === 'call_for_price');
  return parts[0] && isUnsaid ? [...parts, labelOf(PRICE_DISPLAY_OPTIONS, draft.priceDisplay)] : parts;
}

function amenityLabels(draft: OwnerListingDraft): string[] {
  const group = amenityGroups(draft.propertyType).find((each) => each.name === 'amenities');
  if (!group) return [];
  const ticks = groupTicks(group, draft.amenities);
  return group.options.filter((option) => ticks.includes(option.value)).map((option) => option.label);
}

const LISTED_BY: Record<string, string> = { agent: 'Listed by an agent', builder: 'Listed by the builder' };

export const listedByLine = (role: OwnerListingDraft['role']): string => LISTED_BY[role] ?? 'Listed by the owner';

/** The large numbers under the review's photo; only what was answered. */
export function reviewStats(draft: OwnerListingDraft): { value: string; label: string }[] {
  if (draft.propertyType === 'pg') {
    return [
      { value: labelOf(PG_FOR_OPTIONS, draft.pgFor), label: 'The PG is for' },
      { value: draft.pgRooms.length > 0 ? String(draft.pgRooms.length) : '', label: 'Kinds of room' },
      { value: draft.pgTotalBeds, label: 'Beds' },
    ].filter((stat) => stat.value !== '');
  }
  const isHome = draft.category === 'residential';
  const area = givenAreaSqft(draft);
  return [
    { value: isHome ? bedroomsShown(draft.bedrooms) : '', label: draft.bedrooms === '0' ? 'Home' : 'Bedrooms' },
    { value: isHome ? draft.bathrooms : '', label: 'Bathrooms' },
    { value: area === undefined ? '' : Math.round(area).toLocaleString('en-IN'), label: 'Square feet' },
  ].filter((stat) => stat.value !== '');
}

/** How the photos sit: the cover alone, then two, then threes. `slots` counts the Add tile. */
export function photoTileRows(slots: number): number[][] {
  const rows: number[][] = [];
  for (let next = 0; next < slots; ) {
    const size = Math.min(rows.length + 1, 3);
    rows.push(Array.from({ length: Math.min(size, slots - next) }, (_, offset) => next + offset));
    next += size;
  }
  return rows;
}
