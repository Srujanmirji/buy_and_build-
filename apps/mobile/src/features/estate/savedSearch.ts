import type { PublicListing } from '@buybuild/contracts/types';
import { storedSearchAddress } from '@buybuild/utils/search-address';
import { PROPERTY_TYPES, propertyTypeLabel } from './listingDisplay.ts';
import { dealOf } from './deals.ts';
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
import { moreLabels, readMore, writeMore } from './filterChoices.ts';

type Purpose = PublicListing['purpose'];
type PropertyType = PublicListing['propertyType'];
type Furnishing = SearchFilters['furnishing'][number];

/**
 * A saved search lives on the account, so it opens on the website as well as
 * here. The server keeps only its label and a website URL (the alert runs on
 * the API query saved beside it), so the app writes that URL in the website's
 * words and reads website-saved ones back into its own filters.
 *
 * The two filter sets are not identical. What the app has and the website
 * lacks (several types, several furnishings) still alerts exactly, but opens
 * on the website a little wider. What the website has and the app lacks
 * (ownership, RERA, PG room sharing, "any amenity") is left out when opened here.
 */
const SEARCH_PATH = '/properties/search';
const BEDROOMS = ['0', '1', '2', '3', '4'];
const FURNISHINGS: readonly Furnishing[] = ['unfurnished', 'semi_furnished', 'fully_furnished'];
const VERIFIED_POSTED = ['verified_owner', 'bnb_agent'];
const TAB_TYPES: Record<string, PropertyType[]> = {
  commercial: COMMERCIAL_TYPES,
  plots: PLOT_TYPES,
  pg: ['pg'],
};
/** The website's rent tabs; every other tab is a sale search. */
const RENT_TABS = ['rent', 'pg'];
const PG_FOR: readonly PgFor[] = ['men', 'women'];

/** The website's tabs that sell unless the URL says `for=rent`. */
const EITHER_TABS = ['commercial', 'plots'];

/** The website tab a search belongs on. */
function webTab(purpose: Purpose, filters: SearchFilters): string {
  const deal = dealOf(purpose, filters);
  if (deal === 'pg' || deal === 'commercial') return deal;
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

/** The website's search page for these filters. */
export function webSearchUrl(purpose: Purpose, filters: SearchFilters): string {
  const [onlyType] = filters.propertyTypes;
  const tab = webTab(purpose, filters);
  const isUrlType =
    filters.propertyTypes.length === 1 &&
    (onlyType === 'apartment' || onlyType === 'villa' || tab === 'plots');
  const params: [string, string | undefined][] = [
    ['tab', tab],
    ['for', purpose === 'rent' && EITHER_TABS.includes(tab) ? 'rent' : undefined],
    ['city', filters.city.trim() || undefined],
    ['q', filters.q.trim() || undefined],
    [
      'budget',
      BUDGETS[purpose].some((band) => band.id === filters.budget) ? filters.budget : undefined,
    ],
    ['type', isUrlType ? onlyType : undefined],
    ['bhk', [...filters.bedrooms].sort().join(',') || undefined],
    ['furnishing', filters.furnishing.length === 1 ? filters.furnishing[0] : undefined],
    ['owner', filters.isOwnerOnly ? '1' : undefined],
    ['posted', filters.isVerifiedOnly ? VERIFIED_POSTED.join(',') : undefined],
    ['pgfor', filters.pgFor || undefined],
    ['food', filters.hasMeals ? '1' : undefined],
    ['photos', filters.hasPhotosOnly ? '1' : undefined],
    ['sort', WEB_SORT[filters.sort]],
    ...Object.entries(writeMore(filters)),
  ];

  const query = params
    .filter((pair): pair is [string, string] => pair[1] !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return `${SEARCH_PATH}?${query}`;
}

/** The website keeps facings and amenities in the order they were ticked: the order does not make another search. */
const sortedLists = (url: string): string =>
  storedSearchAddress(url).replace(
    /([?&](?:facing|amenities)=)([^&]*)/g,
    (_, key: string, list: string) => key + list.split(/%2C|,/i).sort().join('%2C'),
  );
export const isSameSearch = (one: string, other: string): boolean =>
  sortedLists(one) === sortedLists(other);

/** A website search URL as the app's filters, or null for any other page. */
export function searchFromWebUrl(url: string): { purpose: Purpose; filters: SearchFilters } | null {
  const [path, query = ''] = url.split('?');
  if (path !== SEARCH_PATH) return null;
  const params = parseQuery(query);
  const list = (key: string) => (params[key] ?? '').split(',').filter(Boolean);

  const tab = params.tab;
  const isRent =
    RENT_TABS.includes(tab ?? '') || (EITHER_TABS.includes(tab ?? '') && params.for === 'rent');
  const purpose: Purpose = isRent ? 'rent' : 'sale';
  const type = params.type;
  const plotType = tab === 'plots' ? PLOT_TYPES.find((each) => each === type) : undefined;
  const sort = (Object.keys(WEB_SORT) as SortOrder[]).find(
    (order) => WEB_SORT[order] === params.sort,
  );

  return {
    purpose,
    filters: fitting(purpose, {
      ...EMPTY_FILTERS,
      city: params.city?.trim() ?? '',
      q: params.q?.trim() ?? '',
      propertyTypes: plotType
        ? [plotType]
        : (TAB_TYPES[tab ?? ''] ?? (type === 'apartment' || type === 'villa' ? [type] : [])),
      bedrooms: [...new Set(list('bhk').filter((count) => BEDROOMS.includes(count)))],
      budget: BUDGETS[purpose].some((band) => band.id === params.budget)
        ? (params.budget ?? '')
        : '',
      furnishing: FURNISHINGS.filter((option) => option === params.furnishing),
      isOwnerOnly: params.owner === '1',
      isVerifiedOnly: list('posted').some((posted) => VERIFIED_POSTED.includes(posted)),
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
    filters.isVerifiedOnly ? 'Checked by us' : undefined,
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

/** The first type the words name, for a search whose website URL cannot carry it. */
function namedType(words: readonly string[]): PropertyType | null {
  const named = words.flatMap((word) => word.split(', '));
  return PROPERTY_TYPES.find((type) => named.includes(type.label))?.id ?? null;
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
 * since the URL cannot carry several types or furnishings.
 */
export function savedSearchParts({ label, url }: { label: string; url: string }): SavedSearchParts {
  const search = searchFromWebUrl(url);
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
    propertyType: filters.propertyTypes[0] ?? namedType(words),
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
