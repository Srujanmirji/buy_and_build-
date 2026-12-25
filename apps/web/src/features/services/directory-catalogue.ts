import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';

export function filterValues(value: string | null) {
  return value?.split(',').filter(Boolean) ?? [];
}

export function directorySearchTerms(params: URLSearchParams, expert: boolean) {
  const selection = new Set(filterValues(params.get('serviceFilter')));
  const catalogue = expert ? expertFilters : providerFilters;
  const terms = catalogue.flatMap(({ niches }) =>
    niches.flatMap(({ options }) =>
      options.filter(({ id }) => selection.has(id)).flatMap(({ terms }) => terms),
    ),
  );
  return [...new Set([...filterValues(params.get(expert ? 'type' : 'category')), ...terms])];
}
