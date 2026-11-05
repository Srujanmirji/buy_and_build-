import { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps, staticMapUrl } from '../../../shared/api/google-maps.api';

interface ListingAreaMapProps {
  latitude: number;
  longitude: number;
  place: string;
}

/** Close enough to pick out the street and the buildings around the pin. */
const ZOOM = 17;

/** Google's largest free static size; the box is 280px tall at every width. */
const PREVIEW_SIZE = { width: 640, height: 280 };

/**
 * The property on a Google map, pinned where its poster pinned it.
 *
 * Shows a still image first and loads the moving map only when tapped. Every
 * visitor who scrolled past used to pay for a JavaScript map load ($7 per
 * thousand); the image is $2, lazy-loaded, and most buyers never need more.
 */
export function ListingAreaMap({ latitude, longitude, place }: ListingAreaMapProps) {
  const canvas = useRef<HTMLDivElement>(null);
  const [isInteractive, setIsInteractive] = useState(false);
  const [hasImage, setHasImage] = useState(true);
  const [failed, setFailed] = useState(false);
  const preview = staticMapUrl({ lat: latitude, lng: longitude }, ZOOM, PREVIEW_SIZE);

  useEffect(() => {
    const element = canvas.current;
    if (!isInteractive || !element) return;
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

    void draw();
    return () => {
      cancelled = true;
    };
  }, [isInteractive, latitude, longitude, place]);

  if (failed) return null;

  if (!isInteractive) {
    return (
      <button
        type="button"
        className="property-area-map property-area-map-preview"
        onClick={() => setIsInteractive(true)}
        aria-label={`Show an interactive map of where the property is, in ${place}`}
      >
        {preview && hasImage && (
          <img
            src={preview}
            alt=""
            width={PREVIEW_SIZE.width}
            height={PREVIEW_SIZE.height}
            loading="lazy"
            decoding="async"
            onError={() => setHasImage(false)}
          />
        )}
        <span className="property-area-map-hint">Tap to move and zoom</span>
      </button>
    );
  }

  return (
    <div
      ref={canvas}
      role="region"
      aria-label={`Map of where the property is, in ${place}`}
      className="property-area-map"
    />
  );
}
