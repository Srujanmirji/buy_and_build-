import { SEARCH_BEDROOM_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { AMENITIES } from '@buybuild/utils/listing-form/amenities';
import { FACING_OPTIONS } from '@buybuild/utils/listing-form/post-property';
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
  /** Commercial and plots only: look to rent rather than buy. */
  rentOut: boolean;
  /** Homes: '' | '1'..'4' — at least this many bathrooms. */
  bathrooms: string;
  /** "east,north_east" — any of these directions. */
  facing: string;
  /** Buy only: '' | 'new' | 'resale'. */
  transaction: string;
  /** Buy only: "freehold,leasehold" — any of these. */
  ownership: string;
  /** "lift,gym" — amenity keys, see AMENITY_CHOICES. */
  amenities: string;
  /** Whether a listing needs every chosen amenity or any one of them. */
  amenitiesAny: boolean;
  /** Homes: '' or one of FLOOR_STOPS. */
  minFloor: string;
  maxFloor: string;
  /** Homes: '' or one of AGE_OPTIONS — built at most this many years ago. */
  age: string;
  /** Buy and plots: RERA approved or registered. */
  reraOnly: boolean;
}

export const BATHROOM_OPTIONS = [
  { value: '1', label: '1+' },
  { value: '2', label: '2+' },
  { value: '3', label: '3+' },
  { value: '4', label: '4+' },
] as const;

export const TRANSACTION_OPTIONS = [
  { value: 'new', label: 'New property' },
  { value: 'resale', label: 'Resale' },
] as const;

export const OWNERSHIP_FILTERS = [
  { value: 'freehold', label: 'Freehold' },
  { value: 'leasehold', label: 'Leasehold' },
  { value: 'cooperative_society', label: 'Co-operative society' },
  { value: 'power_of_attorney', label: 'Power of attorney' },
] as const;

/** Floors a range can start or end on; 0 is the ground floor. */
export const FLOOR_STOPS = ['0', '1', '2', '5', '10', '20'] as const;

export const AGE_OPTIONS = [
  { value: '0', label: 'Brand new' },
  { value: '1', label: 'Up to 1 year' },
  { value: '5', label: 'Up to 5 years' },
  { value: '10', label: 'Up to 10 years' },
] as const;

/** Facing directions, in the post form's words. */
export const FACING_FILTERS = FACING_OPTIONS;

/**
 * The amenities worth filtering on, per tab: ticks the post form really offers
 * for that tab's property types (a test holds this to `amenityOptions`), plus
 * the full power-backup level, which the form stores as its own key. Anything
 * the form asks as a separate question (lifts and pantry of an office, a PG's
 * laundry) is not stored in `amenities`, so it is not offered here.
 */
const HOME_AMENITIES = ['lift', 'security', 'cctv', 'gym', 'swimming_pool', 'park', 'children_play_area', 'club_house', 'gas_pipeline', 'visitor_parking', 'rain_water_harvesting', 'power_backup_full'] as const;
const AMENITY_KEYS: Record<PropertyTab, readonly string[]> = {
  buy: HOME_AMENITIES,
  rent: HOME_AMENITIES,
  pg: ['wifi', 'cctv', 'ro_water', 'tv', 'fridge', 'gym', 'power_backup_full'],
  commercial: ['central_ac', 'conference_room', 'reception', 'fire_safety', 'wifi', 'dg_backup', 'power_backup_full', 'truck_access', 'loading_dock', 'three_phase_power', 'high_ceiling'],
  plots: ['corner_plot', 'boundary_wall', 'gated_layout', 'approved_layout', 'wide_road', 'internal_roads', 'borewell', 'fencing', 'irrigation', 'road_access'],
};

export function amenityChoices(tab: PropertyTab): Array<{ value: string; label: string }> {
  return AMENITY_KEYS[tab].map((value) => ({ value, label: AMENITIES[value]?.label ?? value }));
}

const isOneOf = (options: ReadonlyArray<{ value: string }>, value: string | null): value is string =>
  value !== null && options.some((option) => option.value === value);

/** Keeps only the listed values of a comma list, so an edited link cannot send junk. */
const pickList = (raw: string | null, options: ReadonlyArray<{ value: string }>) =>
  (raw ?? '')
    .split(',')
    .filter((value, index, all) => isOneOf(options, value) && all.indexOf(value) === index)
    .join(',');

/** Sale tab and rent tab filters that mean something for a home only. */
const isHomeTab = (tab: PropertyTab) => tab === 'buy' || tab === 'rent';

/** Looking to rent: the rent and PG tabs, and commercial or plots when asked. */
export const isRentSearch = (tab: PropertyTab, rentOut: boolean) =>
  isRentTab(tab) || ((tab === 'commercial' || tab === 'plots') && rentOut);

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

export const BHK_OPTIONS = SEARCH_BEDROOM_OPTIONS;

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
  any_agent: 'agent',
};

export const POSTED_BY_FILTERS = [
  { value: 'owner', label: 'Posted by Owner (Not Verified)' },
  { value: 'verified_owner', label: 'Verified Owner (ID checked)' },
  { value: 'bnb_agent', label: 'Buy N Build Verified Agent' },
  { value: 'any_agent', label: 'Posted by Agent' },
] as const;

/**
 * `agent` is the old URL word, for approved agents. The app's "verified only"
 * links sent it beside both verified words, where it must be dropped; on its
 * own it meant agents.
 */
function postedValues(posted: string): string[] {
  const values = posted.split(',');
  const verifiedOnly = !values.includes('owner') && values.includes('verified_owner') && values.includes('bnb_agent');
  return values
    .map((value) => (value === 'agent' ? (verifiedOnly ? '' : 'any_agent') : value))
    .filter((value) => value in POSTED_BY_QUERY);
}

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
  const isHome = isHomeTab(tab);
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
    minBathrooms: isHome && state.bathrooms ? state.bathrooms : undefined,
    facing: tab !== 'pg' && state.facing ? state.facing : undefined,
    transactionType: tab === 'buy' && state.transaction ? state.transaction : undefined,
    ownership: tab === 'buy' && state.ownership ? state.ownership : undefined,
    amenities: state.amenities || undefined,
    amenitiesMatch: state.amenities && state.amenitiesAny ? 'any' : undefined,
    minFloor: isHome && state.minFloor ? state.minFloor : undefined,
    maxFloor: isHome && state.maxFloor ? state.maxFloor : undefined,
    maxAgeYears: isHome && state.age ? state.age : undefined,
    reraApproved: (tab === 'buy' || tab === 'plots') && state.reraOnly ? 'true' : undefined,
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
  'bathrooms',
  'facing',
  'txn',
  'ownership',
  'amenities',
  'amenany',
  'minfloor',
  'maxfloor',
  'age',
  'rera',
  'for',
];

export const PROPERTY_TABS = ['buy', 'rent', 'pg', 'commercial', 'plots'] as const;

export type PropertyTab = (typeof PROPERTY_TABS)[number];

/** The home types a buyer or tenant can narrow to. Plots and commercial are tabs of their own. */
export const HOME_TYPE_VALUES = [
  'apartment', 'villa', 'independent_house', 'duplex', 'penthouse', 'builder_floor',
  'serviced_apartment', 'farmhouse', 'other_residential',
] as const;

/** The single types a commercial or plots search can narrow to, under the tab's own list. */
export const COMMERCIAL_TYPE_CHOICES = [
  { value: 'commercial_office', label: 'Office' },
  { value: 'commercial_shop', label: 'Shop / showroom' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'hospitality', label: 'Hotel / hospitality' },
  { value: 'other_commercial', label: 'Other commercial' },
] as const;

export const PLOT_TYPE_CHOICES = [
  { value: 'plot', label: 'Plot' },
  { value: 'agricultural', label: 'Agricultural land' },
] as const;

/** The types behind the tabs that are not homes. */
const TAB_TYPES: Partial<Record<PropertyTab, readonly string[]>> = {
  commercial: COMMERCIAL_TYPE_CHOICES.map((choice) => choice.value),
  plots: PLOT_TYPE_CHOICES.map((choice) => choice.value),
  pg: ['pg'],
  buy: HOME_TYPE_VALUES,
  rent: HOME_TYPE_VALUES,
};

/** `type` values the tab can narrow to, beyond "all of them". Empty where the tab has no sub-types. */
export function typeChoices(tab: PropertyTab): ReadonlyArray<{ value: string; label: string }> {
  if (tab === 'commercial') return COMMERCIAL_TYPE_CHOICES;
  if (tab === 'plots') return PLOT_TYPE_CHOICES;
  return [];
}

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
    posted: postedValues(params.get('posted') ?? '').join(','),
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
    rentOut: params.get('for') === 'rent',
    bathrooms: isOneOf(BATHROOM_OPTIONS, params.get('bathrooms')) ? params.get('bathrooms')! : '',
    facing: pickList(params.get('facing'), FACING_OPTIONS),
    transaction: isOneOf(TRANSACTION_OPTIONS, params.get('txn')) ? params.get('txn')! : '',
    ownership: pickList(params.get('ownership'), OWNERSHIP_FILTERS),
    amenities: [...new Set((params.get('amenities') ?? '').split(',').filter((key) => key in AMENITIES))]
      .slice(0, 8)
      .join(','),
    amenitiesAny: params.get('amenany') === '1',
    minFloor: (FLOOR_STOPS as readonly string[]).includes(params.get('minfloor') ?? '') ? params.get('minfloor')! : '',
    maxFloor: (FLOOR_STOPS as readonly string[]).includes(params.get('maxfloor') ?? '') ? params.get('maxfloor')! : '',
    age: isOneOf(AGE_OPTIONS, params.get('age')) ? params.get('age')! : '',
    reraOnly: params.get('rera') === '1',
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
  const state = filterStateFromParams(params);
  const isRenting = isRentSearch(tab, state.rentOut);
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
    propertyType: typeFromParams(params, tab),
    ...apiFilters(state, tab, now),
    sort:
      sort === 'PriceLowHigh'
        ? 'price_low_high'
        : sort === 'PriceHighLow'
          ? 'price_high_low'
          : sort === 'AreaLowHigh'
            ? 'area_low_high'
            : sort === 'AreaHighLow'
              ? 'area_high_low'
              : 'recent',
  };
}

/**
 * The property types a tab searches: its own list, or the single `type` the URL
 * narrows it to. A `type` the tab does not offer is ignored, so a stale link
 * still shows the whole tab. Buy never reaches commercial or land.
 */
function typeFromParams(params: URLSearchParams, tab: PropertyTab): string {
  const all = TAB_TYPES[tab] ?? [];
  const type = params.get('type');
  return type !== null && tab !== 'pg' && all.includes(type) ? type : all.join(',');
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
    [state.bathrooms, state.transaction, state.minFloor, state.maxFloor, state.age].filter(Boolean).length +
    Number(state.reraOnly) +
    state.facing.split(',').filter(Boolean).length +
    state.ownership.split(',').filter(Boolean).length +
    state.amenities.split(',').filter(Boolean).length +
    state.sharing.split(',').filter(Boolean).length
  );
}
