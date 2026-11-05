const SCRIPT_URL = 'https://maps.googleapis.com/maps/api/js';
const CALLBACK = '__buyBuildMapsReady';

declare global {
  interface Window {
    [CALLBACK]?: () => void;
  }
}

/** India, whole: where the map opens when nothing better is known. */
export const INDIA_CENTER = { lat: 22.5, lng: 79 } as const;

/**
 * The key is restricted in Google Cloud to our websites and to the Maps
 * JavaScript and Geocoding APIs, so it is safe in the bundle. Without it the
 * map is simply not offered and the poster pins from their phone instead.
 */
export function isMapPickerAvailable(): boolean {
  return Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
}

let loading: Promise<typeof google.maps> | null = null;

/**
 * Loads Google Maps once, on first use. Each load is billed, so it waits until
 * someone opens the picker rather than running with every form.
 */
export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (typeof window !== 'undefined' && window.google?.maps?.Map)
    return Promise.resolve(window.google.maps);
  if (loading) return loading;

  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return Promise.reject(new Error('The map is not set up yet.'));

  loading = new Promise<typeof google.maps>((resolve, reject) => {
    const fail = () => {
      loading = null;
      reject(new Error('The map could not load. Check your connection and try again.'));
    };
    window[CALLBACK] = () => (window.google?.maps?.Map ? resolve(window.google.maps) : fail());

    const script = document.createElement('script');
    script.src = `${SCRIPT_URL}?key=${encodeURIComponent(key)}&v=weekly&region=IN&callback=${CALLBACK}`;
    script.async = true;
    script.addEventListener('error', () => {
      script.remove();
      fail();
    });
    document.head.append(script);
  });
  return loading;
}

const STATIC_MAP_URL = 'https://maps.googleapis.com/maps/api/staticmap';

/**
 * A still image of a pinned point, from Google's Static Maps API.
 *
 * $2 per thousand against $7 for a JavaScript map load, and no script to
 * download: a listing page shows this, and loads the moving map only when
 * someone asks for it. Null when there is no key, as for the picker.
 */
export function staticMapUrl(
  center: google.maps.LatLngLiteral,
  zoom: number,
  size: { width: number; height: number },
): string | null {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return null;
  const at = `${center.lat},${center.lng}`;
  const query = [
    `center=${at}`,
    `zoom=${zoom}`,
    `size=${size.width}x${size.height}`,
    // Twice the pixels, so it stays sharp on phone screens, at the same price.
    'scale=2',
    `markers=${encodeURIComponent(`color:red|${at}`)}`,
    `key=${encodeURIComponent(key)}`,
  ].join('&');
  return `${STATIC_MAP_URL}?${query}`;
}

/** Finds an address with Google's geocoder. Null when it finds nothing. */
export async function geocode(
  maps: typeof google.maps,
  address: string,
): Promise<google.maps.LatLngLiteral | null> {
  try {
    const { results } = await new maps.Geocoder().geocode({ address, region: 'in' });
    return results[0]?.geometry.location.toJSON() ?? null;
  } catch {
    // No match, or the geocoder refused: the caller opens on the city or India.
    return null;
  }
}
