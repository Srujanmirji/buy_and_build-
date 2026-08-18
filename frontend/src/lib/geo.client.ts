import { zPlace, zPlaceSuggestion, zProblem } from '@buybuild/contracts/schemas';
import type { Place, PlaceSuggestion } from '@buybuild/contracts/types';

/**
 * Places, from the India Post dataset the server holds.
 *
 * Replaces a hard-coded list of four cities. Anyone outside Hyderabad,
 * Hubballi, Bengaluru or Mumbai previously had nowhere to say where they were,
 * even though 19,586 pincodes were already sitting in the database.
 */
async function get<T>(
  path: string,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await fetch(path);
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(problem.success ? (problem.data.detail ?? problem.data.title) : fallback);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

const zSuggestionArray = {
  safeParse(value: unknown) {
    if (!Array.isArray(value)) return { success: false as const };
    const out: PlaceSuggestion[] = [];
    for (const entry of value) {
      const parsed = zPlaceSuggestion.safeParse(entry);
      if (!parsed.success) return { success: false as const };
      out.push(parsed.data);
    }
    return { success: true as const, data: out };
  },
};

export function suggestPlaces(query: string): Promise<PlaceSuggestion[]> {
  return get(
    `/v1/geo/suggest?q=${encodeURIComponent(query)}`,
    zSuggestionArray,
    'Could not search places.',
  );
}

export function lookupPincode(pincode: string): Promise<Place> {
  return get(
    `/v1/geo/pincodes/${encodeURIComponent(pincode)}`,
    zPlace,
    'Could not look up that pincode.',
  );
}

export function findNearestPlace(latitude: number, longitude: number): Promise<Place> {
  return get(`/v1/geo/nearest?lat=${latitude}&lng=${longitude}`, zPlace, 'Could not find your area.');
}

/**
 * Asks the browser where the user is, then names the nearest serviceable area.
 *
 * The browser prompts for permission, and a refusal is an ordinary outcome
 * rather than a failure — the caller falls back to typing a pincode. Nothing
 * is stored beyond the pincode this resolves to.
 */
export function detectMyPlace(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This browser cannot share your location. Enter a pincode instead.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        findNearestPlace(position.coords.latitude, position.coords.longitude).then(resolve, reject);
      },
      (error) => {
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? 'Location access was declined. Enter a pincode instead.'
              : 'Could not read your location. Enter a pincode instead.',
          ),
        );
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  });
}
