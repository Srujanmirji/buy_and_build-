import type { PublicListing } from '@buybuild/contracts/types';
import { PROPERTY_TYPES } from './listingDisplay.ts';
import { BUDGETS, EMPTY_FILTERS, type SearchFilters, type SortOrder } from './searchFilters.ts';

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
 * (possession, parking, house rules) is left out when opened here.
 */
const SEARCH_PATH = '/properties/search';
const BEDROOMS = ['0', '1', '2', '3', '4'];
const FURNISHINGS: readonly Furnishing[] = ['unfurnished', 'semi_furnished', 'fully_furnished'];
const VERIFIED_POSTED = ['verified_owner', 'bnb_agent', 'agent'];
const TAB_TYPES: Record<string, PropertyType[]> = {
  commercial: ['commercial_office', 'commercial_shop', 'warehouse', 'industrial', 'hospitality', 'other_commercial'],
  plots: ['plot', 'agricultural'],
};
const WEB_SORT: Record<SortOrder, string | undefined> = {
  recent: undefined,
  price_low_high: 'PriceLowHigh',
  price_high_low: 'PriceHighLow',
};

/** The website's search page for these filters. */
export function webSearchUrl(purpose: Purpose, filters: SearchFilters): string {
  const [onlyType] = filters.propertyTypes;
  const isHomeType =
    filters.propertyTypes.length === 1 && (onlyType === 'apartment' || onlyType === 'villa');
  const params: [string, string | undefined][] = [
    ['tab', purpose === 'rent' ? 'rent' : 'buy'],
    ['city', filters.city.trim() || undefined],
    ['q', filters.q.trim() || undefined],
    [
      'budget',
      BUDGETS[purpose].some((band) => band.id === filters.budget) ? filters.budget : undefined,
    ],
    ['type', isHomeType ? onlyType : undefined],
    ['bhk', [...filters.bedrooms].sort().join(',') || undefined],
    ['furnishing', filters.furnishing.length === 1 ? filters.furnishing[0] : undefined],
    ['owner', filters.isOwnerOnly ? '1' : undefined],
    ['posted', filters.isVerifiedOnly ? VERIFIED_POSTED.join(',') : undefined],
    ['sort', WEB_SORT[filters.sort]],
  ];

  const query = params
    .filter((pair): pair is [string, string] => pair[1] !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return `${SEARCH_PATH}?${query}`;
}

/** A website search URL as the app's filters, or null for any other page. */
export function searchFromWebUrl(url: string): { purpose: Purpose; filters: SearchFilters } | null {
  const [path, query = ''] = url.split('?');
  if (path !== SEARCH_PATH) return null;
  const params = parseQuery(query);
  const list = (key: string) => (params[key] ?? '').split(',').filter(Boolean);

  const tab = params.tab;
  const purpose: Purpose = tab === 'rent' ? 'rent' : 'sale';
  const type = params.type;
  const sort = (Object.keys(WEB_SORT) as SortOrder[]).find(
    (order) => WEB_SORT[order] === params.sort,
  );

  return {
    purpose,
    filters: {
      ...EMPTY_FILTERS,
      city: params.city?.trim() ?? '',
      q: params.q?.trim() ?? '',
      propertyTypes:
        TAB_TYPES[tab ?? ''] ?? (type === 'apartment' || type === 'villa' ? [type] : []),
      bedrooms: [...new Set(list('bhk').filter((count) => BEDROOMS.includes(count)))],
      budget: BUDGETS[purpose].some((band) => band.id === params.budget)
        ? (params.budget ?? '')
        : '',
      furnishing: FURNISHINGS.filter((option) => option === params.furnishing),
      isOwnerOnly: params.owner === '1',
      isVerifiedOnly: list('posted').some((posted) => VERIFIED_POSTED.includes(posted)),
      sort: sort ?? 'recent',
    },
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

/** What the saved search is called in lists and alerts: "To rent in Hubballi · 2 BHK". */
export function savedSearchLabel(purpose: Purpose, filters: SearchFilters): string {
  const city = filters.city.trim();
  const types = filters.propertyTypes.map(
    (id) => PROPERTY_TYPES.find((type) => type.id === id)?.label ?? id,
  );
  const budget = BUDGETS[purpose].find((band) => band.id === filters.budget)?.label;

  return [
    `${purpose === 'rent' ? 'To rent' : 'For sale'}${city ? ` in ${city}` : ''}`,
    filters.q.trim() ? `“${filters.q.trim()}”` : undefined,
    types.length > 2 ? `${types.length} property types` : types.join(', '),
    [...filters.bedrooms]
      .sort()
      .map((count) => BEDROOM_LABEL[count] ?? `${count} BHK`)
      .join(', '),
    budget,
    filters.furnishing.map((option) => FURNISHING_LABEL[option]).join(', '),
    filters.isOwnerOnly ? 'Owners only' : undefined,
    filters.isVerifiedOnly ? 'Verified sellers' : undefined,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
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
