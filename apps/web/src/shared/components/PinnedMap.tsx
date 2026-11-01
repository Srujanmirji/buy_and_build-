import { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps } from '../api/google-maps.api';
import type { MapPoint } from './LocationPin';

interface PinnedMapProps {
  point: MapPoint;
  onMove: (point: MapPoint) => void;
}

/** Close enough to tell one building from the next. */
const ZOOM = 17;

/**
 * A small map under a pinned location: drag the pin, or tap the map, to move
 * it. Two fingers pan the map on a phone, so the page still scrolls with one.
 */
export function PinnedMap({ point, onMove }: PinnedMapProps) {
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const marker = useRef<google.maps.Marker | null>(null);
  const onMoveRef = useRef(onMove);
  const [failed, setFailed] = useState<string | null>(null);

  onMoveRef.current = onMove;

  useEffect(() => {
    let cancelled = false;

    const open = async () => {
      try {
        const maps = await loadGoogleMaps();
        if (cancelled || !canvas.current) return;

        const position = { lat: point.latitude, lng: point.longitude };
        map.current = new maps.Map(canvas.current, {
          center: position,
          zoom: ZOOM,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: 'cooperative',
        });
        // The classic marker: the newer AdvancedMarkerElement needs a Map ID set
        // up in Google Cloud, and this one does the job without it.
        marker.current = new maps.Marker({
          map: map.current,
          position,
          draggable: true,
          title: 'The property',
        });

        const report = (at: google.maps.LatLng | null | undefined) => {
          if (at) onMoveRef.current({ latitude: at.lat(), longitude: at.lng() });
        };
        marker.current.addListener('dragend', (event: google.maps.MapMouseEvent) =>
          report(event.latLng),
        );
        map.current.addListener('click', (event: google.maps.MapMouseEvent) => {
          marker.current?.setPosition(event.latLng);
          report(event.latLng);
        });
      } catch (cause) {
        if (!cancelled)
          setFailed(cause instanceof Error ? cause.message : 'The map could not load.');
      }
    };

    void open();
    return () => {
      cancelled = true;
      marker.current?.setMap(null);
    };
    // Built once; a new point from outside moves the pin in the effect below.
  }, []);

  useEffect(() => {
    const position = { lat: point.latitude, lng: point.longitude };
    const at = marker.current?.getPosition();
    if (!at || (at.lat() === position.lat && at.lng() === position.lng)) return;
    marker.current?.setPosition(position);
    map.current?.panTo(position);
  }, [point.latitude, point.longitude]);

  if (failed) {
    return (
      <p role="alert" className="text-xs font-semibold text-rose-900">
        {failed} The pin is still saved.
      </p>
    );
  }

  return (
    <div className="w-full">
      <div
        ref={canvas}
        role="region"
        aria-label="Map of the pinned location. Drag the pin, or tap the map, to move it."
        className="h-56 w-full overflow-hidden rounded-xl border border-outline-variant bg-slate-100"
      />
      <p className="mt-1 text-xs text-on-surface-variant">
        Drag the pin, or tap the map, to move it.
      </p>
    </div>
  );
}
