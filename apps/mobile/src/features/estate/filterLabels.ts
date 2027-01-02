import type { PublicListing } from '@buybuild/contracts/types';
import { dealOf } from './deals.ts';
import { propertyTypeLabel } from './listingDisplay.ts';
import { moreLabels, postedLabel } from './filterChoices.ts';
import { BUDGETS, COMMERCIAL_TYPES, type SearchFilters } from './searchFilters.ts';

const BEDROOM_LABEL: Record<string, string> = { '0': '1 RK', '4': '4+ BHK' };
const FURNISHING_LABEL: Record<SearchFilters['furnishing'][number], string> = {
  fully_furnished: 'Furnished',
  semi_furnished: 'Semi-furnished',
  unfurnished: 'Unfurnished',
};
const PG_FOR_LABEL: Record<SearchFilters['pgFor'], string | null> = {
  '': null,
  men: 'For men',
  women: 'For women',
};

/** PG and Commercial are searches by type, so the types that only say which deal it is are not a filter. */
function isDealItself(purpose: PublicListing['purpose'], filters: SearchFilters): boolean {
  const deal = dealOf(purpose, filters);
  return (
    deal === 'pg' ||
    (deal === 'commercial' && filters.propertyTypes.length === COMMERCIAL_TYPES.length)
  );
}

/**
 * What is set on the Filters page, one label each and in its order: "Over ₹2.5
 * Cr", "4+ BHK". The city and the words typed are not on that page, so they
 * are not here.
 */
export function filterLabels(purpose: PublicListing['purpose'], filters: SearchFilters): string[] {
  const types = isDealItself(purpose, filters) ? [] : filters.propertyTypes;
  return [
    BUDGETS[purpose].find((band) => band.id === filters.budget)?.label,
    [...filters.bedrooms]
      .sort()
      .map((id) => BEDROOM_LABEL[id] ?? `${id} BHK`)
      .join(', '),
    types.length > 2 ? `${types.length} property types` : types.map(propertyTypeLabel).join(', '),
    filters.furnishing.map((id) => FURNISHING_LABEL[id]).join(', '),
    filters.isOwnerOnly ? 'Owners only' : null,
    filters.hasPhotosOnly ? 'With photos' : null,
    postedLabel(filters.posted),
    filters.isOwnershipChecked ? 'Ownership checked' : null,
    filters.hasMeals ? 'Meals included' : null,
    PG_FOR_LABEL[filters.pgFor],
    ...moreLabels(filters),
  ].filter((label): label is string => Boolean(label));
}
