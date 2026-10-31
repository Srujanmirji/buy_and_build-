import { useId, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { LocationError, currentPosition, type LocationFailure } from '../api/geo.api';
import { MarketplaceIcon } from './MarketplaceIcon';

export interface MapPoint {
  latitude: number;
  longitude: number;
}

interface LocationPinProps {
  point: MapPoint | null;
  onChange: (point: MapPoint | null) => void;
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
 * An optional pin from the poster's own device, for when they are standing
 * at the property. Shared by the owner's post form, their edit form and the
 * agent portal. The point stays private: buyers see only the rough area.
 */
export function LocationPin({ point, onChange }: LocationPinProps) {
  const labelId = useId();
  const [status, setStatus] = useState<Status>({ state: 'idle' });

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
        Standing at the property? Use your phone&apos;s location. Buyers see only the rough area on a
        map, never the exact spot.
      </p>
      {point ? (
        <p role="status" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-900">
          <MarketplaceIcon name="check" className="h-4 w-4" />
          Location pinned
          <Button variant="ghost" size="sm" className="text-xs underline" onClick={() => onChange(null)}>
            Remove
          </Button>
        </p>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="text-xs gap-1.5"
          onClick={() => void pin()}
          disabled={status.state === 'finding'}
        >
          <MarketplaceIcon name="locate" className="h-4 w-4" />
          {status.state === 'finding' ? 'Finding your location…' : 'Use my current location'}
        </Button>
      )}
      {status.state === 'failed' && (
        <p role="alert" className="text-xs font-semibold text-rose-900">
          {status.message}
        </p>
      )}
    </div>
  );
}
