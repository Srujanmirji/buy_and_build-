import type { PublicListing, SavedSearch } from '@buybuild/contracts/types';
import { PROPERTY_TYPES, propertyTypeLabel } from './listingDisplay.ts';
import { dealOf } from './deals.ts';
import { ALL_TYPES } from './searchRoute.ts';
import {
  BUDGETS,
  COMMERCIAL_TYPES,
  EMPTY_FILTERS,
  PLOT_TYPES,
  filterKind,
  fitting,
  type PgFor,
  type SearchFilters,
  type SortOrder,
} from './searchFilters.ts';
import {
  moreLabels,
  postedLabel,
  readMore,
  readPosted,
  writeMore,
  writePosted,
} from './filterChoices.ts';

type Purpose = PublicListing['purpose'];
type PropertyType = PublicListing['propertyType'];
type Furnishing = SearchFilters['furnishing'][number];

/**
 * A saved search lives on the account, so it opens on the website as well as
 * here. The server keeps only its label and a website URL (the alert runs on
 * the API query saved beside it), so the app writes that URL in the website's
 * words and reads website-saved ones back into its own filters.
 *
 * The website takes one type and one furnishing. Several go under keys of the
 * app's own (`types`, `furnishings`), which the website ignores: such a search
 * still alerts exactly, but opens there a little wider.
 */
const SEARCH_PATH = '/properties/search';
const BEDROOMS = ['0', '1', '2', '3', '4'];
const FURNISHINGS: readonly Furnishing[] = ['unfurnished', 'semi_furnished', 'fully_furnished'];
type WebTab = 'buy' | 'rent' | 'pg' | 'commercial' | 'plots';
/** The website's home types (HOME_TYPE_VALUES in property-filters.ts). */
const HOME_TYPES: PropertyType[] = [
  'apartment',
  'villa',
  'independent_house',
  'duplex',
  'penthouse',
  'builder_floor',
  'serviced_apartment',
  'farmhouse',
  'other_residential',
];
/** The types `type` may name on each tab. */
const TAB_TYPES: Record<WebTab, PropertyType[]> = {
  buy: HOME_TYPES,
  rent: HOME_TYPES,
  commercial: COMMERCIAL_TYPES,
  plots: PLOT_TYPES,
  pg: ['pg'],
};
/** These tabs are their types, so all of them goes without saying. */
const isTypeTab = (tab: WebTab) => tab !== 'buy' && tab !== 'rent';
/** The website's rent tabs; every other tab is a sale search. */
const RENT_TABS = ['rent', 'pg'];
const PG_FOR: readonly PgFor[] = ['men', 'women'];

/** The website's tabs that sell unless the URL says `for=rent`. */
const EITHER_TABS = ['commercial', 'plots'];

/** The website tab a search belongs on. */
function webTab(purpose: Purpose, filters: SearchFilters): WebTab {
  const deal = dealOf(purpose, filters);
  if (deal === 'commercial' || (deal === 'pg' && purpose === 'rent')) return deal;
  if (filterKind(filters) === 'land') return 'plots';
  return purpose === 'rent' ? 'rent' : 'buy';
}
const WEB_SORT: Record<SortOrder, string | undefined> = {
  recent: undefined,
  price_low_high: 'PriceLowHigh',
  price_high_low: 'PriceHighLow',
  area_low_high: 'AreaLowHigh',
  area_high_low: 'AreaHighLow',
};

/** The types as the URL says them: nothing, the website's `type`, or the app's own `types`. */
function typeParams(
  tab: WebTab,
  types: readonly PropertyType[],
): { type?: string; types?: string } {
  const offered = TAB_TYPES[tab];
  const isWholeTab =
    isTypeTab(tab) && types.length === offered.length && types.every((id) => offered.includes(id));
  if (types.length === 0 || isWholeTab) return {};
  const [only] = types;
  if (only && types.length === 1 && offered.includes(only)) return { type: only };
  return { types: [...types].sort().join(',') };
}

/** `encodeURIComponent` leaves these alone, and the server refuses them in a saved search. */
const encode = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*~]/g,
    (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** The longest address the server keeps. */
export const MAX_SAVED_URL = 600;

/** The website's search page for these filters. */
export function webSearchUrl(purpose: Purpose, filters: SearchFilters): string {
  const tab = webTab(purpose, filters);
  const { type, types } = typeParams(tab, filters.propertyTypes);
  const params: [string, string | undefined][] = [
    ['tab', tab],
    ['for', purpose === 'rent' && EITHER_TABS.includes(tab) ? 'rent' : undefined],
    ['city', filters.city.trim() || undefined],
    ['q', filters.q.trim() || undefined],
    [
      'budget',
      BUDGETS[purpose].some((band) => band.id === filters.budget) ? filters.budget : undefined,
    ],
    ['type', type],
    ['types', types],
    ['bhk', [...filters.bedrooms].sort().join(',') || undefined],
    [
      filters.furnishing.length > 1 ? 'furnishings' : 'furnishing',
      [...filters.furnishing].sort().join(',') || undefined,
    ],
    ['owner', filters.isOwnerOnly ? '1' : undefined],
    ['posted', writePosted(filters.posted)],
    ['verified', filters.isOwnershipChecked ? '1' : undefined],
    ['pgfor', filters.pgFor || undefined],
    ['food', filters.hasMeals ? '1' : undefined],
    ['photos', filters.hasPhotosOnly ? '1' : undefined],
    ['sort', WEB_SORT[filters.sort]],
    ...Object.entries(writeMore(filters)),
  ];

  const query = params
    .filter((pair): pair is [string, string] => pair[1] !== undefined)
    .map(([key, value]) => `${key}=${encode(value)}`)
    .join('&');
  return `${SEARCH_PATH}?${query}`;
}

const LIST_KEYS = [
  'types',
  'bhk',
  'furnishings',
  'posted',
  'sharing',
  'ownership',
  'facing',
  'amenities',
];
/**
 * What an address asks, however it is written: the website writes a space as
 * `+` and keeps a list in the order it was ticked. The parameters, not the
 * filters read from them: a key this app does not know still makes another search.
 * The website leaves `tab` out on Buy, and adds its layout and page, which ask nothing.
 */
const ASKS_NOTHING = ['view', 'page'];
function askedBy(url: string): string {
  const [path, query = ''] = url.split('?');
  const asked = Object.entries(parseQuery(query))
    .filter(
      ([key, value]) => value && !ASKS_NOTHING.includes(key) && !(key === 'tab' && value === 'buy'),
    )
    .map(([key, value = '']) => [
      key,
      LIST_KEYS.includes(key) ? value.split(',').sort().join(',') : value,
    ])
    .sort(([one = ''], [other = '']) => (one < other ? -1 : 1));
  return JSON.stringify([path, asked]);
}
export const isSameSearch = (one: string, other: string): boolean =>
  askedBy(one) === askedBy(other);

/** A website search URL as the app's filters, or null for any other page. */
export function searchFromWebUrl(url: string): { purpose: Purpose; filters: SearchFilters } | null {
  const [path, query = ''] = url.split('?');
  if (path !== SEARCH_PATH) return null;
  const params = parseQuery(query);
  const list = (key: string) => (params[key] ?? '').split(',').filter(Boolean);

  // Like the website, an unknown tab is Buy.
  const tab = (Object.keys(TAB_TYPES) as WebTab[]).find((each) => each === params.tab) ?? 'buy';
  const isRent = RENT_TABS.includes(tab) || (EITHER_TABS.includes(tab) && params.for === 'rent');
  const purpose: Purpose = isRent ? 'rent' : 'sale';
  const several = ALL_TYPES.filter((each) => list('types').includes(each));
  const named = several.length > 0 ? several : TAB_TYPES[tab].filter((id) => id === params.type);
  const sort = (Object.keys(WEB_SORT) as SortOrder[]).find(
    (order) => WEB_SORT[order] === params.sort,
  );

  return {
    purpose,
    filters: fitting(purpose, {
      ...EMPTY_FILTERS,
      city: params.city?.trim() ?? '',
      q: params.q?.trim() ?? '',
      propertyTypes: named.length > 0 ? named : isTypeTab(tab) ? TAB_TYPES[tab] : [],
      bedrooms: [...new Set(list('bhk').filter((count) => BEDROOMS.includes(count)))],
      budget: BUDGETS[purpose].some((band) => band.id === params.budget)
        ? (params.budget ?? '')
        : '',
      furnishing: FURNISHINGS.filter((option) =>
        [params.furnishing, ...list('furnishings')].includes(option),
      ),
      isOwnerOnly: params.owner === '1',
      posted: readPosted(params.posted ?? ''),
      isOwnershipChecked: params.verified === '1',
      pgFor: PG_FOR.find((option) => option === params.pgfor) ?? '',
      hasMeals: params.food === '1',
      hasPhotosOnly: params.photos === '1',
      sort: sort ?? 'recent',
      ...readMore((key) => params[key] ?? ''),
    }),
  };
}

/**
 * By hand rather than URLSearchParams, whose read side React Native has not
 * always implemented. A malformed escape keeps its raw text.
 */
function parseQuery(query: string): Record<string, string | undefined> {
  const decode = (text: string) => {
    try {
      return decodeURIComponent(text.replace(/\+/g, ' '));
    } catch {
      return text;
    }
  };
  return Object.fromEntries(
    query
      .split('&')
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf('=');
        return at === -1
          ? [decode(pair), '']
          : [decode(pair.slice(0, at)), decode(pair.slice(at + 1))];
      }),
  );
}

const BEDROOM_LABEL: Record<string, string> = { '0': '1 RK', '4': '4+ BHK' };
const FURNISHING_LABEL: Record<Furnishing, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Fully furnished',
};

const dealWords = (purpose: Purpose) => (purpose === 'rent' ? 'To rent' : 'For sale');

/** PG is a search of its own on both clients, with no entry among the property types. */
const PG_WORDS: Record<SearchFilters['pgFor'], string> = {
  '': 'PG',
  men: 'PG for men',
  women: 'PG for women',
};
const MEALS_WORDS = 'Meals included';
const PHOTOS_WORDS = 'With photos';

/** The filters after kind and place, in the label's order. */
function filterWords(purpose: Purpose, filters: SearchFilters): string[] {
  const types = filters.propertyTypes.map((id) =>
    id === 'pg' ? PG_WORDS[filters.pgFor] : propertyTypeLabel(id),
  );
  const budget = BUDGETS[purpose].find((band) => band.id === filters.budget)?.label;

  return [
    filters.q.trim() ? `“${filters.q.trim()}”` : undefined,
    types.length > 2 ? `${types.length} property types` : types.join(', '),
    [...filters.bedrooms]
      .sort()
      .map((count) => BEDROOM_LABEL[count] ?? `${count} BHK`)
      .join(', '),
    budget,
    filters.furnishing.map((option) => FURNISHING_LABEL[option]).join(', '),
    filters.isOwnerOnly ? 'Owners only' : undefined,
    postedLabel(filters.posted),
    filters.isOwnershipChecked ? 'Ownership checked' : undefined,
    filters.hasMeals ? MEALS_WORDS : undefined,
    filters.hasPhotosOnly ? PHOTOS_WORDS : undefined,
    ...moreLabels(filters),
  ].filter((part): part is string => Boolean(part));
}

/** What the saved search is called in lists and alerts: "To rent in Hubballi · 2 BHK". */
export function savedSearchLabel(purpose: Purpose, filters: SearchFilters): string {
  const city = filters.city.trim();
  return [
    `${dealWords(purpose)}${city ? ` in ${city}` : ''}`,
    ...filterWords(purpose, filters),
  ].join(' · ');
}

const MAX_LABEL = 120;

/** The server cuts a label at MAX_LABEL, mid-word, so the last words are counted instead. */
export function shortLabel(label: string): string {
  const words = label.split(' · ');
  let short = label;
  for (let kept = words.length - 1; kept > 0 && short.length > MAX_LABEL; kept -= 1) {
    short = [...words.slice(0, kept), `${words.length - kept} more`].join(' · ');
  }
  return short;
}

/** The bands as the Saved card words them, where that differs from the filter chips. */
const BUDGET_WORDS: Record<string, string> = {
  '50l-1cr': '₹50 L to ₹1 Cr',
  '1cr-2.5cr': '₹1 Cr to ₹2.5 Cr',
  '10k-25k': '₹10k to ₹25k',
  '25k-50k': '₹25k to ₹50k',
};

/** A label the app wrote; the website writes one free sentence. */
const APP_LABEL = /^(To rent|For sale)( in [^·]+)?( · |$)/;

/** A stored label's words. Older PG searches say "pg" and leave out meals and photos: the URL still has both. */
function storedWords(label: string, filters: SearchFilters): string[] {
  const words = label
    .split(' · ')
    .slice(1)
    .map((word) => (word === 'pg' ? PG_WORDS[filters.pgFor] : word));
  const unsaid = [filters.hasMeals ? MEALS_WORDS : '', filters.hasPhotosOnly ? PHOTOS_WORDS : ''];
  return [...words, ...unsaid.filter((word) => word !== '' && !words.includes(word))];
}

/** The options a label names in one of its words: "Duplex, Penthouse". */
function namedIn<T extends string>(
  words: readonly string[],
  options: readonly { id: T; label: string }[],
): T[] {
  for (const word of words) {
    const named = word
      .split(', ')
      .map((part) => options.find(({ id, label }) => part === label || part === id)?.id);
    if (named.every((id) => id !== undefined)) return named;
  }
  return [];
}

/** How many filters a label speaks of, with the ones `shortLabel` only counted. */
function wordCount(words: readonly string[]): number {
  const more = /^(\d+) more$/.exec(words.at(-1) ?? '');
  return more ? words.length - 1 + Number(more[1]) : words.length;
}

type StoredSearch = Pick<SavedSearch, 'label' | 'url'>;

/**
 * The address of a saved search with everything it asks for. Before `types` and
 * `furnishings` were written, the app's address left out most types and every
 * list of them, so those are read back from the label. Null when the label says
 * there was more but not what ("3 property types"): that search is never the
 * same as another.
 */
export function savedUrl({ label, url }: StoredSearch): string | null {
  const search = searchFromWebUrl(url);
  const params = parseQuery(url.split('?')[1] ?? '');
  if (search === null || !APP_LABEL.test(label) || params.types !== undefined) return url;

  const { purpose, filters } = search;
  // The typed words go first: they may hold a type's name, or the separator.
  const said = filters.q ? label.replace(`“${filters.q}”`, () => '“”') : label;
  const words = said.split(' · ').slice(1);
  const types = params.type ? [] : namedIn(words, PROPERTY_TYPES);
  const furnishing =
    params.furnishing || params.furnishings
      ? []
      : namedIn(
          words,
          FURNISHINGS.map((id) => ({ id, label: FURNISHING_LABEL[id] })),
        );
  const whole: SearchFilters = {
    ...filters,
    propertyTypes: types.length > 0 ? types : filters.propertyTypes,
    furnishing: furnishing.length > 0 ? furnishing : filters.furnishing,
  };

  const counted = words.map((word) => /^(\d+) property types$/.exec(word)?.[1]).find(Boolean);
  const isMissing =
    (counted !== undefined && Number(counted) !== whole.propertyTypes.length) ||
    wordCount(words) > filterWords(purpose, whole).length;
  if (isMissing) return null;
  return types.length > 0 || furnishing.length > 0 ? webSearchUrl(purpose, whole) : url;
}

/**
 * The address to save a search under. The server keeps one search per address,
 * so where an older search that asked for more sits at this one, an empty
 * `types` (which asks for nothing) keeps the new one from replacing it.
 */
export function urlToSave(url: string, saved: readonly StoredSearch[]): string {
  const isTaken = saved.some((search) => search.url === url && !isSavedAs(search, url));
  return isTaken ? `${url}&types=` : url;
}

/** Whether this saved search is the one at `url`. */
export function isSavedAs(search: StoredSearch, url: string): boolean {
  const whole = savedUrl(search);
  return whole !== null && isSameSearch(whole, url);
}

export interface SavedSearchParts {
  /** "To rent in Hubballi", or the stored label when the app cannot read the search. */
  heading: string;
  kind: 'To rent' | 'For sale' | null;
  place: string | null;
  budget: string | null;
  details: string[];
  /** The first type searched for, to pick the card's picture. */
  propertyType: PropertyType | null;
}

/**
 * A saved search for its card. Kind, place and budget come from the URL, which
 * both clients write; the rest from the app's own label when there is one,
 * since an older URL may leave out what the label still counts.
 */
export function savedSearchParts({ label, url }: StoredSearch): SavedSearchParts {
  const search = searchFromWebUrl(savedUrl({ label, url }) ?? url);
  if (search === null)
    return {
      heading: label,
      kind: null,
      place: null,
      budget: null,
      details: [],
      propertyType: null,
    };

  const { purpose, filters } = search;
  const kind = dealWords(purpose);
  const place = filters.city || null;
  const band = BUDGETS[purpose].find((each) => each.id === filters.budget);
  const words = APP_LABEL.test(label) ? storedWords(label, filters) : filterWords(purpose, filters);

  return {
    heading: place ? `${kind} in ${place}` : kind,
    kind,
    place,
    budget: band ? (BUDGET_WORDS[band.id] ?? band.label) : null,
    details: words.filter((word) => word !== band?.label),
    propertyType: filters.propertyTypes[0] ?? null,
  };
}

/**
 * A saved search as a route parameter. Expo Router decodes a parameter however
 * many times it was encoded and then splits it on `&`, so a URL-shaped value
 * arrives cut at its first filter. Base64url has no character it decodes or
 * splits on. The URL is percent-encoded first so a city typed in Kannada
 * survives `btoa`, which only takes Latin-1.
 */
export function searchParam(url: string): string {
  return btoa(encodeURIComponent(url)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function searchFromParam(param: string | undefined): ReturnType<typeof searchFromWebUrl> {
  if (!param) return null;
  try {
    return searchFromWebUrl(decodeURIComponent(atob(param.replace(/-/g, '+').replace(/_/g, '/'))));
  } catch {
    return null;
  }
}
