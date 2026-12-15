import type { BuyerRequirementForSeller, MyBuyerRequirement } from '@buybuild/contracts/types';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';
import { SEARCH_BEDROOM_OPTIONS, budgetText, typeLabel } from '../../requirement-form';

type Facts = Pick<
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

const bedroomWords = (value: number) => SEARCH_BEDROOM_OPTIONS.find((option) => option.value === String(value))?.label ?? `${value}`;

/** The heading line: "Rent · Apartment, Villa in Pune". */
export function requirementTitle(facts: Pick<Facts, 'intent' | 'propertyTypes' | 'city'>): string {
  const kinds = facts.propertyTypes.map(typeLabel).join(', ');
  return `${facts.intent === 'rent' ? 'Rent' : 'Buy'} · ${kinds} in ${facts.city}`;
}

/** What a requirement asks for, as a plain list a screen reader reads in order. */
export function RequirementFacts({ facts }: { facts: Facts }) {
  const budget = budgetText(facts.budgetMinPaise, facts.budgetMaxPaise, formatPropertyPrice, facts.intent === 'rent' ? 'a month' : '');
  const area =
    facts.areaMinSqft !== undefined && facts.areaMaxSqft !== undefined
      ? `${formatArea(facts.areaMinSqft)} – ${formatArea(facts.areaMaxSqft)}`
      : facts.areaMinSqft !== undefined
        ? `${formatArea(facts.areaMinSqft)} and above`
        : facts.areaMaxSqft !== undefined
          ? `Up to ${formatArea(facts.areaMaxSqft)}`
          : null;
  const rows: Array<[string, string]> = [];
  if (facts.localities.length) rows.push(['Localities', facts.localities.join(', ')]);
  if (budget) rows.push(['Budget', budget]);
  if (area) rows.push(['Area', area]);
  if (facts.bedrooms.length) rows.push(['Bedrooms', [...facts.bedrooms].sort().map(bedroomWords).join(', ')]);
  if (facts.furnishing.length) rows.push(['Furnishing', facts.furnishing.map((f) => FURNISHING_WORDS[f] ?? f).join(', ')]);
  if (facts.possession) rows.push(['Possession', facts.possession === 'ready' ? 'Ready to move' : 'Under construction']);

  return (
    <>
      {rows.length > 0 ? (
        <dl className="requirements-meta">
          {rows.map(([term, value]) => (
            <div key={term}>
              <dt className="sr-only">{term}</dt>
              <dd>
                <span aria-hidden="true">{term}: </span>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {facts.note ? <p className="requirements-note">{facts.note}</p> : null}
    </>
  );
}
