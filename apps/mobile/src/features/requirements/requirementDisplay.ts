import type { BuyerRequirementForSeller, MyBuyerRequirement } from '@buybuild/contracts/types';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';
import { dayMonth, daysAgo } from '../../lib/dayWords.ts';
import { SEARCH_BEDROOM_OPTIONS, typeLabel } from './requirementForm.ts';

/** What both views of a requirement (the buyer's own and the lister's) have in common. */
export type RequirementFacts = Pick<
  MyBuyerRequirement | BuyerRequirementForSeller,
  | 'intent'
  | 'propertyTypes'
  | 'city'
  | 'localities'
  | 'budgetMinPaise'
  | 'budgetMaxPaise'
  | 'areaMinSqft'
  | 'areaMaxSqft'
  | 'bedrooms'
  | 'furnishing'
  | 'possession'
  | 'note'
>;

const FURNISHING_WORDS: Record<string, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Fully furnished',
};

/** A kind of property inside a sentence: "flat", "independent house", "PG". */
function kindWord(value: string): string {
  const label = typeLabel(value).split(' / ')[0] ?? '';
  return label === label.toUpperCase() ? label : label.toLowerCase();
}

type Headed = Pick<RequirementFacts, 'intent' | 'propertyTypes'>;

/** "Flat or villa to buy". */
export function requirementKind(facts: Headed): string {
  const kinds = facts.propertyTypes.map(kindWord);
  const last = kinds.at(-1) ?? 'property';
  const words = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} or ${last}` : last;
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} to ${facts.intent === 'rent' ? 'rent' : 'buy'}`;
}

/** The heading line: "Flat or villa to buy in Hubballi". */
export function requirementTitle(facts: Headed & Pick<RequirementFacts, 'city'>): string {
  return `${requirementKind(facts)} in ${facts.city}`;
}

/** The place under a card's kind on the board. The city is said only when the board is not already held to one. */
export function boardPlaces(facts: Pick<RequirementFacts, 'city' | 'localities'>, isCityShown: boolean): string {
  const places = isCityShown || facts.localities.length === 0 ? [...facts.localities, facts.city] : facts.localities;
  return places.join(', ');
}

/** "₹50 L to ₹1 Cr", "Up to ₹50 L", "₹2.5 Cr and above", or null when no budget was given. */
export function budgetText(min: number | undefined, max: number | undefined, isRent: boolean): string | null {
  if (min === undefined && max === undefined) return null;
  const suffix = isRent ? ' a month' : '';
  if (min !== undefined && max !== undefined) return `${formatPropertyPrice(min)} to ${formatPropertyPrice(max)}${suffix}`;
  if (max !== undefined) return `Up to ${formatPropertyPrice(max)}${suffix}`;
  return `${formatPropertyPrice(min as number)} and above${suffix}`;
}

const areaNumber = (sqft: number) => formatArea(sqft).replace(' sq.ft', '');

/** "1,200 to 2,400 sq ft", "1,500 sq ft and above". */
function areaText(min: number | undefined, max: number | undefined): string | null {
  if (min !== undefined && max !== undefined) return `${areaNumber(min)} to ${areaNumber(max)} sq ft`;
  if (min !== undefined) return `${areaNumber(min)} sq ft and above`;
  if (max !== undefined) return `Up to ${areaNumber(max)} sq ft`;
  return null;
}

/** What a requirement asks for, as label and value pairs a screen reader reads in order. Empty answers are left out. */
export function requirementRows(facts: RequirementFacts): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null) => {
    if (value) rows.push({ label, value });
  };
  add('Localities', facts.localities.join(', '));
  add('Budget', budgetText(facts.budgetMinPaise, facts.budgetMaxPaise, facts.intent === 'rent'));
  add('Area', areaText(facts.areaMinSqft, facts.areaMaxSqft));
  add(
    'Bedrooms',
    [...facts.bedrooms]
      .sort((a, b) => a - b)
      .map((value) => SEARCH_BEDROOM_OPTIONS.find((option) => option.value === String(value))?.label ?? String(value))
      .join(', '),
  );
  add('Furnishing', facts.furnishing.map((value) => FURNISHING_WORDS[value] ?? value).join(', '));
  add('Possession', facts.possession ? (facts.possession === 'ready' ? 'Ready to move' : 'Under construction') : null);
  return rows;
}

/** A bar is narrow: rent thousands are said short, "₹25k", as the search's own ranges are. */
const barPrice = (paise: number) => formatPropertyPrice(paise).replace(/,000$/, 'k');

/** A budget choice as its bar says it: "₹50 L to" over "₹1 Cr". */
export function budgetBarWords(min: number | undefined, max: number | undefined): { top: string; label: string } {
  if (min === undefined) return { top: 'Under', label: barPrice(max ?? 0) };
  if (max === undefined) return { top: 'Over', label: barPrice(min) };
  return { top: `${barPrice(min)} to`, label: barPrice(max) };
}

/** The price over an answer to someone's requirement, and whether "a month" goes beside it. */
export function askingPrice(facts: Pick<RequirementFacts, 'intent' | 'budgetMinPaise' | 'budgetMaxPaise'>): {
  budget: string;
  isMonthly: boolean;
} {
  const budget = budgetText(facts.budgetMinPaise, facts.budgetMaxPaise, false);
  return { budget: budget ?? 'Any budget', isMonthly: facts.intent === 'rent' && budget !== null };
}

/** The price said on one line: "₹10,000 to ₹25,000 a month". */
export function priceLine(facts: Parameters<typeof askingPrice>[0]): string {
  const { budget, isMonthly } = askingPrice(facts);
  return isMonthly ? `${budget} a month` : budget;
}

/** Words someone typed, closed with a full stop so that what follows does not run on from them. */
export function asSentence(text: string): string {
  const words = text.trim();
  return /[.!?]$/.test(words) ? words : `${words}.`;
}

const DETAILS = ['Bedrooms', 'Area', 'Furnishing', 'Possession'];

/** What is asked of the property itself, one answer each: "4+ BHK", "Ready to move". */
export function requirementDetails(facts: RequirementFacts): string[] {
  const rows = requirementRows(facts);
  return DETAILS.flatMap((label) => rows.find((row) => row.label === label)?.value ?? []);
}

/** The details as one phrase: "2 BHK, semi-furnished". */
export function detailsLine(facts: RequirementFacts): string {
  return requirementDetails(facts)
    .map((detail, index) => (index > 0 && /^[A-Z][a-z]/.test(detail) ? detail.charAt(0).toLowerCase() + detail.slice(1) : detail))
    .join(', ');
}

/** A requirement's second line: "3 BHK in Gokul Road, Vidyanagar". */
export function requirementLine(facts: RequirementFacts): string {
  return [detailsLine(facts), facts.localities.join(', ')].filter(Boolean).join(' in ');
}

/** After "Posted": "today", "12 December". */
export function postedOn(iso: string, now = new Date()): string {
  return daysAgo(iso, now) === 0 ? 'today' : dayMonth(iso, now);
}
