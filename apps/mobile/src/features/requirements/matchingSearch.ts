import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { BUDGETS, EMPTY_FILTERS } from '../estate/searchFilters.ts';
import { toRouteParams } from '../estate/searchRoute.ts';

/** The home search a requirement describes, as the search page's route. Areas are left out: the search takes one at a time. */
export function matchingSearch(
  requirement: Pick<
    MyBuyerRequirement,
    'intent' | 'city' | 'propertyTypes' | 'bedrooms' | 'budgetMinPaise' | 'budgetMaxPaise'
  >,
): Record<string, string> {
  const purpose = requirement.intent === 'rent' ? 'rent' : 'sale';
  const budget = BUDGETS[purpose].find(
    (band) =>
      band.minPaise === requirement.budgetMinPaise && band.maxPaise === requirement.budgetMaxPaise,
  );
  const params = toRouteParams(purpose, {
    ...EMPTY_FILTERS,
    city: requirement.city,
    propertyTypes: [...requirement.propertyTypes],
    bedrooms: requirement.bedrooms.map(String),
    budget: budget?.id ?? '',
  });
  return Object.fromEntries(
    Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}
