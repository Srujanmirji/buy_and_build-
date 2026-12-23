import { useSyncExternalStore } from 'react';
import type { Place } from '@buybuild/contracts/types';

/**
 * Where the user is, as a real place.
 *
 * This used to hold one of five hard-coded city names. Anyone in Belagavi,
 * Mysuru or Nashik had to pretend to be somewhere else, and the header and the
 * properties hero each kept their own idea of the city — which is how the
 * header could read "Hubballi–Dharwad" while the page below searched Mumbai.
 *
 * A place is now the pincode, district and state the server resolved, so there
 * is one answer and it covers all 19,586 pincodes in the database.
 */
const STORAGE_KEY = 'buybuild_location_v2';
const LOCATION_CHANGED_EVENT = 'buybuild:location-changed';

/**
 * Somewhere to start before the user has said. Hubballi is where the client
 * operates, so a first-time visitor sees a market with listings in it rather
 * than an empty page.
 */
export const DEFAULT_PLACE: Place = {
  pincode: '580020',
  district: 'Dharwad',
  city: 'Hubballi',
  state: 'Karnataka',
  latitude: 15.3647,
  longitude: 75.124,
  isDeliverable: true,
};

/**
 * What the header and headings show: "Noida", the name people use. The postal
 * district, "Gautam Buddha Nagar", stands in when the town is not known, and
 * for places saved in the browser before cities were.
 */
export function placeLabel(place: Pick<Place, 'city' | 'district'>): string {
  return place.city || place.district;
}

export function getStoredPlace(): Place {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PLACE;

    // Storage is user-writable, so this is untrusted input rather than a value
    // we can assume kept its shape.
    const parsed = JSON.parse(raw) as Partial<Place>;
    if (
      typeof parsed?.pincode !== 'string' ||
      !/^[1-9][0-9]{5}$/.test(parsed.pincode) ||
      typeof parsed.district !== 'string' ||
      typeof parsed.state !== 'string'
    ) {
      return DEFAULT_PLACE;
    }

    return {
      pincode: parsed.pincode,
      district: parsed.district,
      ...(typeof parsed.city === 'string' ? { city: parsed.city } : {}),
      state: parsed.state,
      latitude: typeof parsed.latitude === 'number' ? parsed.latitude : null,
      longitude: typeof parsed.longitude === 'number' ? parsed.longitude : null,
      isDeliverable: parsed.isDeliverable !== false,
    };
  } catch {
    return DEFAULT_PLACE;
  }
}

export function setStoredPlace(place: Place): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(place));
  } catch {
    // Private mode or quota. The event below still fires, so this session
    // agrees with itself even when nothing can be written down.
  }
  window.dispatchEvent(new CustomEvent(LOCATION_CHANGED_EVENT, { detail: place }));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(LOCATION_CHANGED_EVENT, onChange);
  // `storage` fires when another tab changes it, so every tab agrees.
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(LOCATION_CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

// Cached so getSnapshot returns a stable reference between changes —
// useSyncExternalStore loops forever if handed a fresh object each call.
let cachedRaw: string | null = null;
let cachedPlace: Place = DEFAULT_PLACE;

function getSnapshot(): Place {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedPlace = getStoredPlace();
  }
  return cachedPlace;
}

/** Subscribe a component to the selected place. */
export function useSelectedPlace(): Place {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_PLACE);
}
