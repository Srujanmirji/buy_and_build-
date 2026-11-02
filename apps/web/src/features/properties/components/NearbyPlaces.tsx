import { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps } from '../../../shared/api/google-maps.api';

interface NearbyPlacesProps {
  latitude: number;
  longitude: number;
}

/** Google Places types per category; a category matches any of them. */
const CATEGORIES = [
  { id: 'schools', label: 'Schools', types: ['school', 'primary_school', 'secondary_school'] },
  { id: 'hospitals', label: 'Hospitals & clinics', types: ['hospital'] },
  { id: 'transit', label: 'Bus & train', types: ['bus_station', 'train_station', 'transit_station'] },
  { id: 'atms', label: 'ATMs', types: ['atm'] },
  { id: 'banks', label: 'Banks', types: ['bank'] },
  { id: 'temples', label: 'Temples', types: ['hindu_temple'] },
  { id: 'shopping', label: 'Shopping', types: ['shopping_mall', 'supermarket'] },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Metres: about a ten-minute drive in a city. */
const SEARCH_RADIUS = 3000;
const MAX_RESULTS = 5;

interface NearbyPlace {
  id: string;
  name: string;
  metres: number;
}

type Result = { state: 'loading' } | { state: 'done'; places: NearbyPlace[] };

/** Straight-line distance in metres (haversine): what "0.4 km away" means here. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** "350 m" under a kilometre, "1.2 km" above. */
export function distanceLabel(metres: number): string {
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
}

/**
 * Schools, hospitals, transport and more around the listing's pin, from Google
 * Places. Asked for only when the list scrolls into view and a category is
 * picked, and kept for the visit: Google's terms do not allow storing these
 * results, and every search is billed. If Places will not answer, the list is
 * left out rather than showing an error on every listing.
 */
export function NearbyPlaces({ latitude, longitude }: NearbyPlacesProps) {
  const root = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [active, setActive] = useState<CategoryId>('schools');
  const [results, setResults] = useState<Partial<Record<CategoryId, Result>>>({});
  const [isUnavailable, setIsUnavailable] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setIsVisible(true);
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Each category is asked once a visit; a search finishing after the buyer
  // switched category still fills its own tab, and nothing lands after unmount.
  const requested = useRef(new Set<CategoryId>());
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isVisible || isUnavailable || requested.current.has(active)) return;
    requested.current.add(active);
    const category = active;
    setResults((current) => ({ ...current, [category]: { state: 'loading' } }));

    const search = async () => {
      try {
        const maps = await loadGoogleMaps();
        const { Place, SearchNearbyRankPreference } = (await maps.importLibrary('places')) as google.maps.PlacesLibrary;
        const center = { lat: latitude, lng: longitude };
        const types = CATEGORIES.find((option) => option.id === category)?.types ?? [];
        const { places } = await Place.searchNearby({
          fields: ['id', 'displayName', 'location'],
          // Primary type only: "hospital" should not bring back a pharmacy.
          includedPrimaryTypes: [...types],
          locationRestriction: { center, radius: SEARCH_RADIUS },
          maxResultCount: MAX_RESULTS,
          rankPreference: SearchNearbyRankPreference.DISTANCE,
        });
        if (!isMounted.current) return;
        const found = places
          .filter((place) => place.location && place.displayName)
          .map((place) => ({
            id: place.id,
            name: place.displayName ?? '',
            metres: metresBetween(center, place.location!.toJSON()),
          }));
        setResults((current) => ({ ...current, [category]: { state: 'done', places: found } }));
      } catch {
        // Places not enabled for the key, quota, or offline: leave the list out.
        if (isMounted.current) setIsUnavailable(true);
      }
    };

    void search();
  }, [isVisible, isUnavailable, active, latitude, longitude]);

  if (isUnavailable) return null;

  const result = results[active];
  const activeLabel = CATEGORIES.find((option) => option.id === active)?.label ?? '';

  return (
    <div ref={root} className="property-nearby">
      <h3 className="property-detail-subhead">Nearby places</h3>
      <div className="property-nearby-categories" role="group" aria-label="Kind of place">
        {CATEGORIES.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === active}
            onClick={() => setActive(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {!result || result.state === 'loading' ? (
          <p className="property-detail-muted">Finding {activeLabel.toLowerCase()} nearby…</p>
        ) : result.places.length === 0 ? (
          <p className="property-detail-muted">
            No {activeLabel.toLowerCase()} found within {SEARCH_RADIUS / 1000} km.
          </p>
        ) : (
          <ul className="property-nearby-list" aria-label={`${activeLabel} near the property`}>
            {result.places.map((place) => (
              <li key={place.id}>
                <span>{place.name}</span>
                <span>{distanceLabel(place.metres)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="property-nearby-source">Straight-line distance from the pin. Places from Google Maps.</p>
    </div>
  );
}
