import type { BuyerRequirementForSeller, MyBuyerRequirement } from '@buybuild/contracts/types';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';
import { formatShortDate } from '../../lib/dates.ts';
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

/** The heading line: "Rent · Apartment, Villa in Pune". */
export function requirementTitle(facts: Pick<RequirementFacts, 'intent' | 'propertyTypes' | 'city'>): string {
  return `${facts.intent === 'rent' ? 'Rent' : 'Buy'} · ${facts.propertyTypes.map(typeLabel).join(', ')} in ${facts.city}`;
}

/** "₹50 L – ₹1 Cr", "Up to ₹50 L", "₹2.5 Cr and above", or null when no budget was given. */
export function budgetText(min: number | undefined, max: number | undefined, isRent: boolean): string | null {
  if (min === undefined && max === undefined) return null;
  const suffix = isRent ? ' a month' : '';
  if (min !== undefined && max !== undefined) return `${formatPropertyPrice(min)} – ${formatPropertyPrice(max)}${suffix}`;
  if (max !== undefined) return `Up to ${formatPropertyPrice(max)}${suffix}`;
  return `${formatPropertyPrice(min as number)} and above${suffix}`;
}

function areaText(min: number | undefined, max: number | undefined): string | null {
  if (min !== undefined && max !== undefined) return `${formatArea(min)} – ${formatArea(max)}`;
  if (min !== undefined) return `${formatArea(min)} and above`;
  if (max !== undefined) return `Up to ${formatArea(max)}`;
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

export function postedOn(iso: string): string {
  return formatShortDate(iso) ?? '';
}
