import type { PlaceSuggestion, PlaceSummaryLink } from '@buybuild/contracts/types';
import { isOffline } from '../../lib/network.ts';
import type { ListingDeal } from '../estate/deals.ts';
import { foundNoun } from '../estate/searchResults.ts';

/** A city somebody chose. The state tells two towns of one name apart on screen. */
export interface ChosenCity {
  name: string;
  state: string | null;
}

export interface City extends ChosenCity {
  /** The city's page in `/v1/listings/places`, or null when it has too few homes to have one. */
  slug: string | null;
}

export interface CityOption extends City {
  /** Live listings, when the API counts them. Null says nothing either way: a city with 1 or 2 is not counted. */
  total: number | null;
}

/** The `q` ceiling of `/v1/geo/suggest`, and longer than any city's address. */
const MAX_CITY_TEXT = 80;

/** The popular list is not virtualised; the rest of India is a search away. */
const MAX_POPULAR = 12;

/** Offered only when the API lists no city: a young market, a slow reply or no connection. */
const LAUNCH_CITIES: readonly CityOption[] = ['Dharwad', 'Hubballi'].map((name) => ({
  name,
  state: 'Karnataka',
  slug: null,
  total: null,
}));

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const listed = (places: readonly PlaceSummaryLink[] | undefined, name: string) =>
  places?.find((place) => same(place.name, name) || same(place.slug, name));

/** Whether a link's `city` can be one: a page address ("navi-mumbai") or a name. Anything else is ignored. */
export function isCityAddress(param: string | undefined): param is string {
  return param !== undefined && param.length <= MAX_CITY_TEXT && /^[a-z0-9][a-z0-9 .-]*$/i.test(param);
}

function fromAddress(param: string, stored: ChosenCity | null, places: readonly PlaceSummaryLink[] | undefined): City {
  const words = param.replace(/-/g, ' ');
  const known = listed(places, param) ?? listed(places, words);
  // The list has no state; the one already kept still tells two towns of one name apart.
  if (known) return { name: known.name, state: stored && same(stored.name, known.name) ? stored.state : null, slug: known.slug };
  if (stored && same(stored.name, words)) return { ...stored, slug: null };
  return { name: words.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()), state: null, slug: null };
}

/**
 * The city a screen is about: the one in the address, else the one chosen, else
 * (only for someone who never chose) the busiest. A chosen city with no homes
 * stays chosen, so its screens can say so.
 */
export function resolveCity(
  param: string | undefined,
  stored: ChosenCity | null,
  places: readonly PlaceSummaryLink[] | undefined,
): City {
  if (isCityAddress(param)) return fromAddress(param, stored, places);
  if (stored) return { ...stored, slug: listed(places, stored.name)?.slug ?? null };
  const busiest = places?.[0];
  if (busiest) return { name: busiest.name, state: null, slug: busiest.slug };
  return { name: 'Dharwad', state: 'Karnataka', slug: null };
}

/** The busiest listed cities, in the API's order. */
export function popularCities(places: readonly PlaceSummaryLink[] | undefined): readonly CityOption[] {
  if (!places?.length) return LAUNCH_CITIES;
  return places.slice(0, MAX_POPULAR).map(({ name, slug, total }) => ({ name, state: null, slug, total }));
}

/** What to ask `/v1/geo/suggest`, or null when it could only answer with nothing. */
export function suggestQuery(typed: string): string | null {
  const words = typed.trim().slice(0, MAX_CITY_TEXT);
  if (/^\d+$/.test(words)) return words.length === 6 ? words : null;
  return words.length >= 2 ? words : null;
}

/**
 * One row for each city. The API also answers with areas and pincodes, and a
 * buyer here is choosing the city they are in.
 */
export function suggestedCities(
  suggestions: readonly PlaceSuggestion[],
  places: readonly PlaceSummaryLink[] | undefined,
): CityOption[] {
  const cities = new Map<string, CityOption>();
  for (const { city, district, state } of suggestions) {
    const name = city ?? district;
    const key = `${name}|${state}`.toLowerCase();
    if (cities.has(key)) continue;
    const known = listed(places, name);
    cities.set(key, { name, state, slug: known?.slug ?? null, total: known?.total ?? null });
  }
  return [...cities.values()];
}

/** The small line under a city's name: its state and, where counted, how much is listed. */
export function cityDetail({ state, total }: CityOption): string | undefined {
  const count = total === null ? null : `${total} ${total === 1 ? 'property' : 'properties'}`;
  return [state, count].filter(Boolean).join(', ') || undefined;
}

export function noHomesLine(deal: ListingDeal, cityName: string): string {
  return `No ${foundNoun(deal)} in ${cityName} yet`;
}

/** Two towns can share a name, so the states must agree when both are known. */
export function isSameCity(a: ChosenCity, b: ChosenCity): boolean {
  return same(a.name, b.name) && (a.state === null || b.state === null || same(a.state, b.state));
}

/** `idle`: nothing to ask yet, so show the popular cities. */
export type CitySearchStatus = 'idle' | 'loading' | 'results' | 'empty' | 'error' | 'offline';

export function citySearchStatus({
  typed,
  asked,
  found,
  error,
}: {
  typed: string;
  /** What the request on hand was for: behind `typed` until typing pauses. */
  asked: string | null;
  /** How many cities that request found; undefined until it answers. */
  found: number | undefined;
  error: unknown;
}): CitySearchStatus {
  const wanted = suggestQuery(typed);
  if (wanted === null) return 'idle';
  if (wanted !== asked) return 'loading';
  if (found !== undefined) return found > 0 ? 'results' : 'empty';
  if (!error) return 'loading';
  return isOffline(error) ? 'offline' : 'error';
}
