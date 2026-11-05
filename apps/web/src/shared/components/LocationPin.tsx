import { useId, useRef, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { LocationError, currentPosition, type LocationFailure } from '../api/geo.api';
import { isMapPickerAvailable } from '../api/google-maps.api';
import { MapPicker } from './MapPicker';
import { PinnedMap } from './PinnedMap';
import { MarketplaceIcon } from './MarketplaceIcon';

export interface MapPoint {
  latitude: number;
  longitude: number;
}

interface LocationPinProps {
  point: MapPoint | null;
  onChange: (point: MapPoint | null) => void;
  /** The address typed so far, so the map opens on the right area. */
  near?: string;
}

/** Six places is about ten centimetres, finer than any phone's fix. */
const COORD_DECIMALS = 6;
const round = (value: number) => Number(value.toFixed(COORD_DECIMALS));

type Status = { state: 'idle' | 'finding' } | { state: 'failed'; message: string };

/** The pin is optional, so every failure ends by saying the form goes on without it. */
const FAILURE: Record<LocationFailure, string> = {
  unsupported: 'This browser cannot share your location.',
  denied: 'Location access was declined.',
  timeout: 'Finding your location took too long. Try again.',
  unavailable: 'Your device could not find where you are. Check that Location Services is on for this browser.',
};

/**
 * An optional pin, dropped on a map or taken from the poster's own device when
 * they are standing at the property. Shared by the owner's post form, their
 * edit form and the agent portal. Buyers see the pin on the listing's map (the
 * owner's decision, 2026-11-01); the written address and phone stay private.
 */
export function LocationPin({ point, onChange, near }: LocationPinProps) {
  const labelId = useId();
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const [isMapOpen, setIsMapOpen] = useState(false);
  const pinned = useRef<HTMLParagraphElement>(null);
  const hasMap = isMapPickerAvailable();

  const pin = async () => {
    setStatus({ state: 'finding' });
    try {
      // A fresh, precise fix: a cached one could be from somewhere else.
      const coords = await currentPosition({ enableHighAccuracy: true, maximumAge: 0 });
      onChange({ latitude: round(coords.latitude), longitude: round(coords.longitude) });
      setStatus({ state: 'idle' });
    } catch (cause) {
      const reason = cause instanceof LocationError ? FAILURE[cause.reason] : 'Could not find your location.';
      setStatus({ state: 'failed', message: `${reason} The pin is optional; you can carry on without it.` });
    }
  };

  return (
    <div role="group" aria-labelledby={labelId} className="grid justify-items-start gap-2">
      <p id={labelId} className="text-sm font-bold text-on-surface">
        Pin the property on a map <span className="font-normal text-on-surface-variant">(optional)</span>
      </p>
      <p className="text-xs text-on-surface-variant">
        {hasMap
          ? 'Find it on the map, or use your phone’s location if you are standing there.'
          : 'Standing at the property? Use your phone’s location.'}{' '}
        Buyers see the pin on the listing’s map; your full address and number stay private.
      </p>
      {point ? (
        <>
          <p
            ref={pinned}
            role="status"
            tabIndex={-1}
            className="inline-flex flex-wrap items-center gap-2 text-sm font-bold text-emerald-900"
          >
            <MarketplaceIcon name="check" className="h-4 w-4" />
            Location pinned
            <Button
              variant="ghost"
              size="md"
              className="text-xs underline"
              onClick={() => void pin()}
              disabled={status.state === 'finding'}
            >
              {status.state === 'finding' ? 'Finding your location…' : 'Use my current location'}
            </Button>
            <Button variant="ghost" size="md" className="text-xs underline" onClick={() => onChange(null)}>
              Remove
            </Button>
          </p>
          {hasMap && (
            <PinnedMap
              point={point}
              onMove={(moved) => onChange({ latitude: round(moved.latitude), longitude: round(moved.longitude) })}
            />
          )}
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          {hasMap && (
            <Button variant="outline" size="md" className="text-xs gap-1.5" onClick={() => setIsMapOpen(true)}>
              <MarketplaceIcon name="pin" className="h-4 w-4" />
              Pin on map
            </Button>
          )}
          <Button
            variant="outline"
            size="md"
            className="text-xs gap-1.5"
            onClick={() => void pin()}
            disabled={status.state === 'finding'}
          >
            <MarketplaceIcon name="locate" className="h-4 w-4" />
            {status.state === 'finding' ? 'Finding your location…' : 'Use my current location'}
          </Button>
        </div>
      )}
      {status.state === 'failed' && (
        <p role="alert" className="text-xs font-semibold text-rose-900">
          {status.message}
        </p>
      )}
      {isMapOpen && (
        <MapPicker
          point={point}
          near={near}
          onConfirm={(picked) => {
            onChange({ latitude: round(picked.latitude), longitude: round(picked.longitude) });
            setStatus({ state: 'idle' });
          }}
          onClose={() => {
            setIsMapOpen(false);
            // The button that opened the map is gone once a pin is set, so focus
            // would otherwise fall to the page; land it on the pinned notice.
            requestAnimationFrame(() => pinned.current?.focus());
          }}
        />
      )}
    </div>
  );
}
