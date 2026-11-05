import { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps } from '../../../shared/api/google-maps.api';

interface ListingAreaMapProps {
  latitude: number;
  longitude: number;
  place: string;
}

/** Close enough to pick out the street and the buildings around the pin. */
const ZOOM = 17;

/**
 * The property on a Google map, pinned where its poster pinned it.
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
        const position = { lat: latitude, lng: longitude };
        const map = new maps.Map(element, {
          center: position,
          zoom: ZOOM,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: 'cooperative',
        });
        new maps.Marker({ map, position, title: `The property, ${place}` });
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
      aria-label={`Map of where the property is, in ${place}`}
      className="property-area-map"
    />
  );
}
