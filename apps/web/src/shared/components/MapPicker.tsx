import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { INDIA_CENTER, geocode, loadGoogleMaps } from '../api/google-maps.api';
import { LocationError, currentPosition } from '../api/geo.api';
import { ICON_TIP } from '../lib/icon-tip';
import { MarketplaceIcon } from './MarketplaceIcon';
import type { MapPoint } from './LocationPin';

interface MapPickerProps {
  /** The pin already set, if any: the map opens on it. */
  point: MapPoint | null;
  /** What the poster typed (locality, city, pincode): the map opens there when there is no pin yet. */
  near?: string;
  onConfirm: (point: MapPoint) => void;
  onClose: () => void;
}

/** Close enough to tell one building from the next. */
const ZOOM_ON_PIN = 18;
const ZOOM_ON_AREA = 16;
const ZOOM_ON_INDIA = 5;

type Status = { state: 'loading' } | { state: 'ready' } | { state: 'failed'; message: string };

/**
 * A full-screen map with a fixed pin in the middle: the poster drags the map
 * until the pin sits on the property, then confirms. Dragging the map is far
 * easier on a phone than dragging a marker under a thumb.
 *
 * Mounted only while open, so Google Maps (billed per load) loads only when
 * someone asks for it.
 */
export function MapPicker({ point, near, onConfirm, onClose }: MapPickerProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const [status, setStatus] = useState<Status>({ state: 'loading' });
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;

    const open = async () => {
      try {
        const maps = await loadGoogleMaps();
        const area = point ? null : near?.trim() ? await geocode(maps, near) : null;
        if (cancelled || !canvas.current) return;

        const center = point
          ? { lat: point.latitude, lng: point.longitude }
          : (area ?? INDIA_CENTER);
        map.current = new maps.Map(canvas.current, {
          center,
          zoom: point ? ZOOM_ON_PIN : area ? ZOOM_ON_AREA : ZOOM_ON_INDIA,
          disableDefaultUI: true,
          zoomControl: true,
          mapTypeControl: true,
          clickableIcons: false,
          gestureHandling: 'greedy',
        });
        setStatus({ state: 'ready' });
      } catch (cause) {
        if (cancelled) return;
        setStatus({
          state: 'failed',
          message: cause instanceof Error ? cause.message : 'The map could not load.',
        });
      }
    };

    void open();
    return () => {
      cancelled = true;
    };
    // Opens once, on the pin or place it was given; later edits do not move it.
  }, []);

  const goToMe = async () => {
    setLocating(true);
    setNotice(null);
    try {
      const coords = await currentPosition({ enableHighAccuracy: true, maximumAge: 0 });
      map.current?.panTo({ lat: coords.latitude, lng: coords.longitude });
      map.current?.setZoom(ZOOM_ON_PIN);
    } catch (cause) {
      setNotice(
        cause instanceof LocationError
          ? 'Could not find your location. Drag the map instead.'
          : 'Could not find your location.',
      );
    } finally {
      setLocating(false);
    }
  };

  const confirm = () => {
    const center = map.current?.getCenter();
    if (!center) return;
    onConfirm({ latitude: center.lat(), longitude: center.lng() });
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-surface p-0 backdrop:bg-slate-950/60 sm:m-auto sm:h-[min(720px,90dvh)] sm:w-[min(960px,92vw)] sm:rounded-2xl"
    >
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
        <header className="flex items-start justify-between gap-4 px-4 py-3 sm:px-6">
          <div>
            <h2 id={titleId} className="text-base font-bold text-on-surface">
              Pin the property
            </h2>
            <p className="text-xs text-on-surface-variant">
              Drag the map until the pin sits on the property. Buyers will see this pin on your listing.
            </p>
          </div>
          <Button
            variant="ghost"
            size="md"
            className="group relative min-w-11 shrink-0"
            onClick={() => dialog.current?.close()}
          >
            <MarketplaceIcon name="close" className="h-5 w-5" />
            <span className="sr-only">Close</span>
            <span
              aria-hidden="true"
              data-tip="Close"
              className={`pointer-events-none absolute inset-0 group-focus-visible:after:block [@media(hover:hover)]:group-hover:after:block ${ICON_TIP}`}
            />
          </Button>
        </header>

        <div className="relative bg-slate-100">
          <div ref={canvas} className="absolute inset-0" />
          {status.state === 'ready' && (
            // The tip of the pin marks the centre of the map, which is what gets saved.
            <MarketplaceIcon
              name="pin"
              className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-full text-rose-600 drop-shadow"
            />
          )}
          {status.state === 'loading' && (
            <p
              role="status"
              className="absolute inset-0 grid place-items-center text-sm font-semibold text-on-surface-variant"
            >
              Loading the map…
            </p>
          )}
          {status.state === 'failed' && (
            <p
              role="alert"
              className="absolute inset-0 grid place-items-center px-6 text-center text-sm font-semibold text-rose-900"
            >
              {status.message} The pin is optional; you can close this and carry on.
            </p>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Button
            variant="outline"
            size="md"
            className="gap-1.5 text-xs"
            onClick={() => void goToMe()}
            disabled={status.state !== 'ready' || locating}
          >
            <MarketplaceIcon name="locate" className="h-4 w-4" />
            {locating ? 'Finding you…' : 'Use my location'}
          </Button>
          {notice && (
            <p role="alert" className="text-xs font-semibold text-rose-900">
              {notice}
            </p>
          )}
          <Button variant="primary" size="md" onClick={confirm} disabled={status.state !== 'ready'}>
            Confirm location
          </Button>
        </footer>
      </div>
    </dialog>
  );
}
