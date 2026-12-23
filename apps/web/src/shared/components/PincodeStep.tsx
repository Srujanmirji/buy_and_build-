import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Place, PlaceSuggestion } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { lookupPincode } from '../api/geo.api';
import { placeLabel } from '../stores/location.store';

interface PincodeStepProps {
  /** The city or area picked by name; its pincode only stands in for it. */
  place: PlaceSuggestion;
  onBack: () => void;
  onChoose: (place: Place) => void;
}

/**
 * Asks for the buyer's own pincode after a city was picked by name.
 *
 * Shops name the pincodes they serve, so one pincode standing in for a whole
 * city hides every shop in the rest of it.
 */
export function PincodeStep({ place, onBack, onChoose }: PincodeStepProps) {
  const [pincode, setPincode] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    formRef.current?.querySelector('input')?.focus();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      setError('A pincode is six digits.');
      return;
    }
    setIsChecking(true);
    setError('');
    try {
      onChoose(await lookupPincode(pincode, placeLabel(place)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not look up that pincode.');
      setIsChecking(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-3">
      <Input
        id="location-own-pincode"
        label={`Your pincode in ${place.label}`}
        value={pincode}
        onChange={(event) => setPincode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        error={error}
        helperText="We use it to show the sellers that serve your area."
        inputMode="numeric"
        autoComplete="postal-code"
      />
      <Button type="submit" isLoading={isChecking} className="w-full">
        Use this pincode
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={onBack}>
          Back to search
        </Button>
        <Button variant="ghost" onClick={() => onChoose(place)}>
          Skip and use {place.pincode}
        </Button>
      </div>
    </form>
  );
}
