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

/** The heading line: "Flat or villa to buy in Hubballi". */
export function requirementTitle(facts: Pick<RequirementFacts, 'intent' | 'propertyTypes' | 'city'>): string {
  const kinds = facts.propertyTypes.map(kindWord);
  const last = kinds.at(-1) ?? 'property';
  const words = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} or ${last}` : last;
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} to ${facts.intent === 'rent' ? 'rent' : 'buy'} in ${facts.city}`;
}

/** "₹50 L – ₹1 Cr", "Up to ₹50 L", "₹2.5 Cr and above", or null when no budget was given. */
export function budgetText(min: number | undefined, max: number | undefined, isRent: boolean): string | null {
  if (min === undefined && max === undefined) return null;
  const suffix = isRent ? ' a month' : '';
  if (min !== undefined && max !== undefined) return `${formatPropertyPrice(min)} – ${formatPropertyPrice(max)}${suffix}`;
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

/** The same answers on one line, in the order asked for: "Vidyanagar · 2 BHK · Semi-furnished". */
export function requirementLine(facts: RequirementFacts, order: readonly string[]): string {
  const rows = requirementRows(facts);
  return order.flatMap((label) => rows.find((row) => row.label === label)?.value ?? []).join(' · ');
}

/** After "Posted": "today", "12 December". */
export function postedOn(iso: string, now = new Date()): string {
  return daysAgo(iso, now) === 0 ? 'today' : dayMonth(iso, now);
}
