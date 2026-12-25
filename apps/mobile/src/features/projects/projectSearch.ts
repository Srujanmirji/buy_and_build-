import type { ProjectCard } from '@buybuild/contracts/types';

/**
 * The all-projects list: its filters as route parameters (project rule: a
 * search lives in the URL), what they ask the server, and how pages join.
 */
export const STAGES = [
  { value: '', label: 'Any stage' },
  { value: 'upcoming', label: 'New launch' },
  { value: 'under_construction', label: 'Under construction' },
  { value: 'ready', label: 'Ready to move' },
] as const;

export const BEDROOMS = [
  { value: '', label: 'Any' },
  { value: '0', label: '1 RK' },
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4+' },
] as const;

export interface ProjectFilters {
  /** '' is every city. */
  city: string;
  q: string;
  stage: (typeof STAGES)[number]['value'];
  bedrooms: (typeof BEDROOMS)[number]['value'];
  /** A builder's slug. */
  builder: string;
}

export const PROJECT_PAGE_SIZE = 24;
/** The server cuts a longer search off. */
export const MAX_PROJECT_SEARCH = 100;
const EVERY_CITY = 'all';

/** Anything unknown is dropped: an address is user-editable. */
export function projectFilters(
  params: Record<string, string | string[] | undefined>,
  chosenCity: string,
): ProjectFilters {
  const one = (key: string) => {
    const value = params[key];
    return ((Array.isArray(value) ? value[0] : value) ?? '').trim();
  };
  const builder = one('builder');
  // A builder's projects are wherever they are, unless the address also names a city.
  const city = one('city') || (builder ? EVERY_CITY : chosenCity);
  return {
    city: city === EVERY_CITY ? '' : city,
    q: one('q').slice(0, MAX_PROJECT_SEARCH),
    stage: STAGES.find((stage) => stage.value === one('stage'))?.value ?? '',
    bedrooms: BEDROOMS.find((choice) => choice.value === one('bhk'))?.value ?? '',
    builder,
  };
}

/** The list's address for a city. "Every city" has to be said, or the chosen one fills in. */
export const projectListParams = (city: string) => ({ city: city || EVERY_CITY });

export function projectQuery(filters: ProjectFilters, offset: number): string {
  const pairs: [string, string][] = [
    ['city', filters.city],
    ['q', filters.q],
    ['construction', filters.stage],
    ['bedrooms', filters.bedrooms],
    ['builder', filters.builder],
  ];
  return [
    `limit=${PROJECT_PAGE_SIZE}`,
    `offset=${offset}`,
    ...pairs
      .filter(([, value]) => value !== '')
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`),
  ].join('&');
}

/** As `mergePages` in lib/pages.ts, for projects, which have their own code. */
export function mergeProjectPages(
  pages: readonly { items: readonly ProjectCard[]; total: number; received?: number }[],
): {
  items: ProjectCard[];
  total: number;
  nextOffset: number | null;
} {
  const seen = new Set<string>();
  const fresh = pages.map((page) =>
    page.items.filter((item) => !seen.has(item.projectCode) && seen.add(item.projectCode)),
  );
  const fetched = pages.reduce((sum, page) => sum + (page.received ?? page.items.length), 0);
  const total = pages.at(-1)?.total ?? 0;
  return {
    items: fresh.flat(),
    total,
    nextOffset: (fresh.at(-1)?.length ?? 0) > 0 && fetched < total ? fetched : null,
  };
}

export function countTitle(total: number, filters: ProjectFilters, builderName?: string): string {
  const count = `${total} ${total === 1 ? 'project' : 'projects'}`;
  if (filters.builder && builderName) return `${count} by ${builderName}`;
  return filters.city ? `${count} in ${filters.city}` : count;
}
