import { problemError } from './problem';
import { zDistrictAreas, zPincodePlace, zPlace, zPlaceSuggestion } from '@buybuild/contracts/schemas';
import type { DistrictAreas, PincodePlace, Place, PlaceSuggestion } from '@buybuild/contracts/types';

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
    throw problemError(response, json, fallback);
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

export function lookupPincode(pincode: string): Promise<PincodePlace> {
  return get(
    `/v1/geo/pincodes/${encodeURIComponent(pincode)}`,
    zPincodePlace,
    'Could not look up that pincode.',
  );
}

/** The named areas of a district, nearest to the given place first. */
export function listDistrictAreas(place: Place): Promise<DistrictAreas> {
  const params = new URLSearchParams({ district: place.district });
  if (place.latitude !== null && place.longitude !== null) {
    params.set('lat', String(place.latitude));
    params.set('lng', String(place.longitude));
  }
  return get(`/v1/geo/areas?${params}`, zDistrictAreas, 'Could not load the areas.');
}

export function findNearestPlace(latitude: number, longitude: number): Promise<Place> {
  return get(`/v1/geo/nearest?lat=${latitude}&lng=${longitude}`, zPlace, 'Could not find your area.');
}

/** A desktop finds itself over Wi-Fi, and the first fix can take well over ten seconds. */
const LOCATION_TIMEOUT_MS = 20_000;

/** Each way the browser can fail needs a different next step from the person. */
function locationErrorMessage(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Location access was declined. Enter a pincode instead.';
    case error.TIMEOUT:
      return 'Finding your location took too long. Try again, or enter a pincode.';
    default:
      // On a Mac this is usually Location Services being off for the browser.
      return 'Your device could not find where you are. Check that Location Services is on for this browser, or enter a pincode.';
  }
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
        reject(new Error(locationErrorMessage(error)));
      },
      { timeout: LOCATION_TIMEOUT_MS, maximumAge: 300_000 },
    );
  });
}
