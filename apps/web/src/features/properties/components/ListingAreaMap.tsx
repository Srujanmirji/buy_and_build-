import { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps } from '../../../shared/api/google-maps.api';

interface ListingAreaMapProps {
  latitude: number;
  longitude: number;
  place: string;
}

/** A neighbourhood: streets readable, the whole circle in view. */
const ZOOM = 15;
/** Metres. The public point is rounded to two decimals, up to about 700 m off. */
const AREA_RADIUS = 700;
/** --property-ink: Google Maps draws on a canvas and cannot read CSS variables. */
const INK = '#0a2936';

/**
 * The listing's area on a Google map: a pin at the rounded public point and a
 * circle round it, so nobody reads the pin as the front door. The exact point
 * never reaches this page.
 *
 * Each map load is billed, so it waits until the map is about to scroll into
 * view rather than loading with every listing page.
 */
export function ListingAreaMap({ latitude, longitude, place }: ListingAreaMapProps) {
  const canvas = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let cancelled = false;

    const draw = async () => {
      try {
        const maps = await loadGoogleMaps();
        if (cancelled) return;
        const center = { lat: latitude, lng: longitude };
        const map = new maps.Map(element, {
          center,
          zoom: ZOOM,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: 'cooperative',
        });
        new maps.Marker({ map, position: center, title: `Around ${place}` });
        new maps.Circle({
          map,
          center,
          radius: AREA_RADIUS,
          strokeColor: INK,
          strokeOpacity: 0.5,
          strokeWeight: 1,
          fillColor: INK,
          fillOpacity: 0.08,
          clickable: false,
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    if (typeof IntersectionObserver === 'undefined') {
      void draw();
      return () => {
        cancelled = true;
      };
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void draw();
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [latitude, longitude, place]);

  if (failed) return null;

  return (
    <div
      ref={canvas}
      role="region"
      aria-label={`Map of the area around ${place}`}
      className="property-area-map"
    />
  );
}
