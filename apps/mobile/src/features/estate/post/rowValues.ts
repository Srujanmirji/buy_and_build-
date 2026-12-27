import { amenityGroups, groupTicks } from '@buybuild/utils/listing-form/amenities';
import { PRICE_DISPLAY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import {
  CATEGORIES,
  PG_FOR_OPTIONS,
  TRANSACTION_OPTIONS,
  givenAreaSqft,
  stepSummary,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import type { DraftStep } from './draftFlow.ts';
import { locationLines } from './moreLocation.ts';

/** The short answers the posting steps show in a row, a stepper or the review. Pure, so they are tested without a phone. */

interface Option<T extends string = string> {
  value: T;
  label: string;
}

export const labelOf = (options: readonly Option[], value: string): string => options.find((option) => option.value === value)?.label ?? '';

/** The same options in the design's shorter words; one it does not reword keeps its own. */
export function named<T extends string>(options: readonly Option<T>[], names: Partial<Record<T, string>>): Option<T>[] {
  return options.map((option) => ({ ...option, label: names[option.value] ?? option.label }));
}

/** The first few of a long list, and any chosen ones from the rest of it. */
export function firstOptions<T extends string>(options: readonly Option<T>[], count: number, ...chosen: readonly string[]): Option<T>[] {
  return options.filter((option, index) => index < count || chosen.includes(option.value));
}

/** A letter of a pill's label, a little generous, and what is around the pills: the page's edges, the card's and the gaps. */
const LETTER = 8.2;
const AROUND = 60;
const PILL_GAP = 8;

/** Whether these answers can share one row evenly with none of their words broken. */
export function fitsOneRow(options: readonly Option[], width: number, fontScale: number): boolean {
  const each = (width - AROUND - PILL_GAP * (options.length - 1)) / options.length;
  return options.every((option) => option.label.length * LETTER * fontScale + PILL_GAP <= each);
}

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

/** What a stepper can read: a typed "2,850" without its commas. */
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
  return step === 'location' ? locationLines(draft).join('\n') : stepSummary(step, draft);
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

/** "Lift, parking, park and 5 more": what is picked on step 6, for its rules page. */
export function amenitiesLine(draft: OwnerListingDraft): string {
  const labels = amenityGroups(draft.propertyType).flatMap((group) => group.options.filter((option) => draft.amenities.includes(option.value)).map((option) => option.label));
  const shown = asPhrase(labels.slice(0, 3));
  return labels.length > 3 ? `${shown} and ${labels.length - 3} more` : shown;
}

export const postedByLine = (role: OwnerListingDraft['role']): string => `Posted by ${role || 'owner'}`;

/** The short facts under the review's price; only what was answered. */
export function reviewFacts(draft: OwnerListingDraft): { icon: 'user' | 'bed' | 'door' | 'bath' | 'area'; text: string }[] {
  if (draft.propertyType === 'pg') {
    const kinds = draft.pgRooms.length;
    return [
      { icon: 'user' as const, text: labelOf(PG_FOR_OPTIONS, draft.pgFor) },
      { icon: 'door' as const, text: kinds > 0 ? `${kinds} ${kinds === 1 ? 'kind' : 'kinds'} of room` : '' },
      { icon: 'bed' as const, text: draft.pgTotalBeds ? `${draft.pgTotalBeds} beds` : '' },
    ].filter((fact) => fact.text !== '');
  }
  const isHome = draft.category === 'residential';
  const area = givenAreaSqft(draft);
  const many = (count: string, one: string) => (isHome && count !== '' && count !== '0' ? `${bedroomsShown(count)} ${one}${count === '1' ? '' : 's'}` : '');
  return [
    { icon: 'bed' as const, text: isHome && draft.bedrooms === '0' ? bedroomsShown('0') : many(draft.bedrooms, 'bed') },
    { icon: 'bath' as const, text: many(draft.bathrooms, 'bath') },
    { icon: 'area' as const, text: area === undefined ? '' : `${Math.round(area).toLocaleString('en-IN')} sq ft` },
  ].filter((fact) => fact.text !== '');
}
