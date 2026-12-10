import { budgetsFor, findBand } from './budget-bands';
import type { ListingFilters } from '../../shared/api/listings-search.api';

/**
 * The property filters as the URL holds them, and what they mean to the API.
 *
 * Kept apart from the page so the translation can be tested on its own: the
 * URL speaks a shopper's language ("4+ BHK", "available within 15 days"), the
 * API speaks counts and dates.
 */
/** Who a rental is open to, as the search chips name them. */
export const TENANT_FILTERS = [
  { value: 'family', label: 'Family' },
  { value: 'bachelor_men', label: 'Bachelors (men)' },
  { value: 'bachelor_women', label: 'Bachelors (women)' },
  { value: 'company', label: 'Company lease' },
] as const;

export interface PropertyFilterState {
  /** "2,3" — 4 stands for four or more. */
  bhk: string;
  furnishing: string;
  possession: string;
  /** '' | 'two_wheeler' | 'four_wheeler'. */
  parking: string;
  ownerOnly: boolean;
  verifiedOnly: boolean;
  /** Seller badges, any of them: "owner" (not verified) and "agent" (approved agent). */
  posted: string;
  /** '' | 'now' | '15' | '30' — days from today. */
  available: string;
  /** Rent only: '' or who it must be open to — family, bachelor_men, bachelor_women, company. */
  tenant: string;
  petsOnly: boolean;
  nonVegOnly: boolean;
  /** PG only: '' | 'men' | 'women'. A PG for anyone matches both. */
  pgFor: string;
  /** PG only: at least one meal included. */
  foodOnly: boolean;
  /** PG only: "1,2" — beds per room, 4 for four or more. */
  sharing: string;
  /** '' or one of AREA_STOPS, in sq ft. Not offered for a PG, which rents a bed. */
  minArea: string;
  maxArea: string;
  photosOnly: boolean;
}

/** The sizes offered as area bounds, in sq ft: a flat's range, then a plot's. */
export const AREA_STOPS = ['500', '750', '1000', '1500', '2000', '3000', '5000', '10000'] as const;

const isAreaStop = (value: string | null): value is string =>
  value !== null && (AREA_STOPS as readonly string[]).includes(value);

export const PG_FOR_FILTERS = [
  { value: 'women', label: 'For women' },
  { value: 'men', label: 'For men' },
] as const;

export const SHARING_FILTERS = [
  { value: '1', label: 'Single room' },
  { value: '2', label: 'Twin sharing' },
  { value: '3', label: 'Triple sharing' },
  { value: '4', label: '4+ sharing' },
] as const;

/** The tabs that price by the month. */
export const isRentTab = (tab: PropertyTab) => tab === 'rent' || tab === 'pg';

export const BHK_OPTIONS = [
  { value: '0', label: '1 RK' },
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4', label: '4+ BHK' },
] as const;

export const FURNISHING_OPTIONS = [
  { value: '', label: 'Any furnishing' },
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'semi_furnished', label: 'Semi-furnished' },
  { value: 'fully_furnished', label: 'Fully furnished' },
] as const;

export const POSSESSION_OPTIONS = [
  { value: 'ready', label: 'Ready to move' },
  { value: 'under_construction', label: 'Under construction' },
] as const;

export const PARKING_OPTIONS = [
  { value: 'four_wheeler', label: 'Car parking' },
  { value: 'two_wheeler', label: 'Bike parking' },
] as const;

export const AVAILABILITY_OPTIONS = [
  { value: 'now', label: 'Available now' },
  { value: '15', label: 'Within 15 days' },
  { value: '30', label: 'Within 30 days' },
] as const;

/** The seller-badge filters, in the URL's words and the API's. */
const POSTED_BY_QUERY: Record<string, string> = {
  owner: 'owner_unverified',
  verified_owner: 'owner_verified',
  bnb_agent: 'bnb_verified_agent',
  agent: 'agent_verified',
};

export const POSTED_BY_FILTERS = [
  { value: 'owner', label: 'Posted by Owner (Not Verified)' },
  { value: 'verified_owner', label: 'Verified Owner (ID checked)' },
  { value: 'bnb_agent', label: 'Buy N Build Verified Agent' },
  { value: 'agent', label: 'Posted by Agent (Verified)' },
] as const;

function postedByQuery(posted: string): string | undefined {
  const kinds = posted.split(',').map((value) => POSTED_BY_QUERY[value]).filter(Boolean);
  return kinds.length ? kinds.join(',') : undefined;
}

/** Adds or removes one BHK choice, keeping the list sorted and free of repeats. */
export function toggleBhk(current: string, value: string): string {
  const chosen = new Set(current.split(',').filter(Boolean));
  if (chosen.has(value)) chosen.delete(value);
  else chosen.add(value);
  return [...chosen].sort().join(',');
}

/** The calendar date, in the viewer's own time zone, `days` from `today`. */
function dateAfter(today: Date, days: number): string {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/**
 * The API filters for this state.
 *
 * Bedrooms and furnishing mean nothing for a plot or a shop, and possession
 * means nothing for a rental, so each only applies where it makes sense — a
 * stale `bhk` in a shared link must not empty the plots tab.
 */
export function apiFilters(
  state: PropertyFilterState,
  tab: PropertyTab,
  today: Date,
): Partial<ListingFilters> {
  const isHome = tab === 'buy' || tab === 'rent';
  const days = state.available === 'now' ? 0 : Number(state.available);

  return {
    bedrooms: isHome && state.bhk ? state.bhk : undefined,
    furnishing: isHome && state.furnishing ? state.furnishing : undefined,
    possession: !isRentTab(tab) && state.possession ? state.possession : undefined,
    parking: tab !== 'plots' && tab !== 'pg' && state.parking ? state.parking : undefined,
    listedBy: state.ownerOnly ? 'owner' : undefined,
    verified: state.verifiedOnly ? 'true' : undefined,
    postedBy: postedByQuery(state.posted),
    availableBy:
      tab === 'rent' && state.available && Number.isFinite(days) ? dateAfter(today, days) : undefined,
    // House rules belong to rentals; a stale key in a shared link must not empty "Buy".
    tenant: tab === 'rent' && state.tenant ? state.tenant : undefined,
    pets: tab === 'rent' && state.petsOnly ? 'true' : undefined,
    nonVeg: tab === 'rent' && state.nonVegOnly ? 'true' : undefined,
    pgFor: tab === 'pg' && state.pgFor ? state.pgFor : undefined,
    food: tab === 'pg' && state.foodOnly ? 'true' : undefined,
    sharing: tab === 'pg' && state.sharing ? state.sharing : undefined,
    minAreaSqft: tab !== 'pg' && state.minArea ? Number(state.minArea) : undefined,
    maxAreaSqft: tab !== 'pg' && state.maxArea ? Number(state.maxArea) : undefined,
    hasPhotos: state.photosOnly ? 'true' : undefined,
  };
}

/** The URL keys behind PropertyFilterState — what "Clear filters" removes. */
export const FILTER_KEYS = [
  'bhk',
  'furnishing',
  'possession',
  'parking',
  'owner',
  'verified',
  'available',
  'tenant',
  'pets',
  'nonveg',
  'pgfor',
  'food',
  'sharing',
  'minarea',
  'maxarea',
  'photos',
];

export const PROPERTY_TABS = ['buy', 'rent', 'pg', 'commercial', 'plots'] as const;

export type PropertyTab = (typeof PROPERTY_TABS)[number];

/** The property types behind the tabs that are not homes. */
const TAB_TYPES: Partial<Record<PropertyTab, string>> = {
  commercial: 'commercial_office,commercial_shop,warehouse,industrial,hospitality,other_commercial',
  plots: 'plot,agricultural',
  pg: 'pg',
};

/** Everything that can be rented except a PG, which has its own tab. */
const RENT_TYPES = [
  'apartment', 'villa', 'independent_house', 'duplex', 'penthouse', 'builder_floor', 'serviced_apartment',
  'farmhouse', 'other_residential', 'commercial_office', 'commercial_shop', 'warehouse', 'industrial', 'hospitality', 'other_commercial',
  'plot', 'agricultural',
].join(',');

/** A URL is user-editable, so an unrecognised tab falls back rather than 500s. */
export function tabFromParams(params: URLSearchParams): PropertyTab {
  const raw = params.get('tab');
  return PROPERTY_TABS.includes(raw as PropertyTab) ? (raw as PropertyTab) : 'buy';
}

export function filterStateFromParams(params: URLSearchParams): PropertyFilterState {
  return {
    bhk: params.get('bhk') ?? '',
    furnishing: params.get('furnishing') ?? '',
    possession: params.get('possession') ?? '',
    parking: params.get('parking') ?? '',
    ownerOnly: params.get('owner') === '1',
    verifiedOnly: params.get('verified') === '1',
    // Only the values this page offers, so an edited link cannot send junk.
    posted: (params.get('posted') ?? '')
      .split(',')
      .filter((value) => value in POSTED_BY_QUERY)
      .join(','),
    available: params.get('available') ?? '',
    tenant: TENANT_FILTERS.some((option) => option.value === params.get('tenant')) ? params.get('tenant')! : '',
    petsOnly: params.get('pets') === '1',
    nonVegOnly: params.get('nonveg') === '1',
    pgFor: PG_FOR_FILTERS.some((option) => option.value === params.get('pgfor')) ? params.get('pgfor')! : '',
    foodOnly: params.get('food') === '1',
    sharing: (params.get('sharing') ?? '')
      .split(',')
      .filter((value) => SHARING_FILTERS.some((option) => option.value === value))
      .join(','),
    minArea: isAreaStop(params.get('minarea')) ? params.get('minarea')! : '',
    maxArea: isAreaStop(params.get('maxarea')) ? params.get('maxarea')! : '',
    photosOnly: params.get('photos') === '1',
  };
}

/**
 * The whole search, read from the URL.
 *
 * One function for both sides: the server loader has only a URL to work from,
 * and the page's own filters live in the URL too. Two derivations of the same
 * query would drift, and the one that drifted would be the one Google reads.
 *
 * `fallbackCity` is where the visitor has said they are — known in the browser,
 * not on the server, so a server render falls back to the default place and the
 * browser re-runs the search once it knows better.
 */
export function listingQueryFromParams(
  params: URLSearchParams,
  fallbackCity: string,
  now: Date,
): ListingFilters {
  const tab = tabFromParams(params);
  const isRenting = isRentTab(tab);
  const budget = findBand(budgetsFor(isRenting), params.get('budget') ?? 'all');
  const sort = params.get('sort') ?? 'Relevance';

  return {
    city: params.get('city') || fallbackCity,
    minPricePaise: budget.minPricePaise,
    maxPricePaise: budget.maxPricePaise,
    q: params.get('q') || undefined,
    purpose: isRenting ? 'rent' : 'sale',
    // Commercial and plots are property types rather than purposes, and each
    // tab is several of them: a shop is as commercial as an office.
    // A PG is priced per bed, so the Rent tab leaves PGs to their own tab.
    propertyType: TAB_TYPES[tab] ?? homeType(params) ?? (tab === 'rent' ? RENT_TYPES : undefined),
    ...apiFilters(filterStateFromParams(params), tab, now),
    sort:
      sort === 'PriceLowHigh'
        ? 'price_low_high'
        : sort === 'PriceHighLow'
          ? 'price_high_low'
          : 'recent',
  };
}

/** Apartment or villa, from `type`. Anything else in the URL is ignored. */
function homeType(params: URLSearchParams): string | undefined {
  const type = params.get('type');
  // The home types the search offers (HOME_TYPES in property-search.ts, which imports this file).
  const homeTypes = ['apartment', 'villa', 'builder_floor', 'serviced_apartment', 'farmhouse'];
  return type !== null && homeTypes.includes(type) ? type : undefined;
}

/** How many filters beyond tab, place, text and budget are on. Each BHK counts. */
export function activeFilterCount(state: PropertyFilterState): number {
  return (
    state.bhk.split(',').filter(Boolean).length +
    [state.furnishing, state.possession, state.parking, state.available, state.tenant, state.minArea, state.maxArea]
      .filter(Boolean).length +
    Number(state.ownerOnly) +
    Number(state.verifiedOnly) +
    state.posted.split(',').filter(Boolean).length +
    Number(state.petsOnly) +
    Number(state.nonVegOnly) +
    Number(Boolean(state.pgFor)) +
    Number(state.foodOnly) +
    Number(state.photosOnly) +
    state.sharing.split(',').filter(Boolean).length
  );
}
