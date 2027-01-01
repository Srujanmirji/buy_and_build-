import { useEffect, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { Input } from '@buybuild/ui/Input';
import { lookupPincode } from '../../../shared/api/geo.api';
import { toUserProfile } from '../../../shared/hooks/use-phone-otp';
import { placeLabel } from '../../../shared/stores/location.store';
import type { UserProfile } from '../../../shared/types/auth';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';
import { completeOnboarding } from '../onboarding.api';

interface BasicDetailsFormProps {
  onSaved: (user: UserProfile) => void;
  /** Leaves the account unfinished; the account page asks again later. */
  onSkip: () => void;
  /** The button's words: where saving takes them. */
  continueLabel?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The details asked once, after the first sign-in: name, email, address.
 *
 * This was a five-step wizard — a goal, a city, a delivery speed, a grid of
 * interests, then the name — and compulsory, so someone who signed in to see
 * one phone number met all five first. Now it is one screen, it can be
 * skipped, and it asks only what an order or an owner's call back needs.
 */
export function BasicDetailsForm({ onSaved, onSkip, continueLabel = 'Save and continue' }: BasicDetailsFormProps) {
  const isOrdering = useIsOrderingOpen();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [pincode, setPincode] = useState('');
  const [place, setPlace] = useState<{ city: string; state: string } | null>(null);
  const [lookup, setLookup] = useState<'idle' | 'looking' | string>('idle');
  const [addressLine, setAddressLine] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // City and state from the pincode, so nobody has to type either.
  useEffect(() => {
    setPlace(null);
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setLookup('idle');
      return;
    }
    let isCurrent = true;
    setLookup('looking');
    lookupPincode(pincode)
      .then((found) => {
        if (!isCurrent) return;
        setPlace({ city: placeLabel(found), state: found.state });
        setLookup('idle');
      })
      .catch((cause: unknown) => {
        if (isCurrent) setLookup(cause instanceof Error ? cause.message : 'Could not check that pincode.');
      });
    return () => {
      isCurrent = false;
    };
  }, [pincode]);

  // A pincode the server does not know is said at once, not on Save.
  const lookupFailed = lookup !== 'idle' && lookup !== 'looking' ? lookup : '';
  const errors = {
    fullName: fullName.trim() === '' ? 'Enter your name.' : '',
    email: email.trim() !== '' && !EMAIL.test(email.trim()) ? 'Enter an email like name@example.com, or leave it empty.' : '',
    pincode: !/^[1-9]\d{5}$/.test(pincode)
      ? 'Enter the 6-digit pincode.'
      : lookupFailed || (place === null ? 'Finding your area…' : ''),
  };
  const shown = (field: keyof typeof errors) => (showErrors ? errors[field] || undefined : undefined);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (Object.values(errors).some(Boolean) || place === null) {
      setShowErrors(true);
      return;
    }

    setSaveError('');
    setIsSaving(true);
    try {
      const session = await completeOnboarding({
        fullName: fullName.trim(),
        city: place.city,
        pincode,
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(addressLine.trim() ? { addressLine: addressLine.trim() } : {}),
      });
      onSaved({
        ...toUserProfile(session),
        email: email.trim(),
        city: place.city,
        pincode,
      });
    } catch (cause) {
      // Not saved means not finished: say so, and keep what they typed.
      setSaveError(cause instanceof Error ? cause.message : 'Could not save your details. Please try again.');
      setIsSaving(false);
    }
  };

  return (
    <Card className="max-w-xl mx-auto p-6 sm:p-8 border border-outline-variant" data-testid="basic-details-form">
      <form onSubmit={(event) => void save(event)} noValidate className="space-y-5">
        <header className="space-y-1">
          <h1 className="font-heading font-black text-2xl text-on-surface">A few details</h1>
          <p className="text-sm text-on-surface-variant">
            So owners and sellers know who is calling. You can change these on your account
            page any time.
          </p>
        </header>

        <Input
          id="details-name"
          label="Full name"
          autoComplete="name"
          maxLength={120}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          error={shown('fullName')}
        />

        <Input
          id="details-email"
          label="Email (optional)"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={shown('email')}
          helperText={isOrdering ? 'For receipts and invoices.' : undefined}
        />

        <div className="grid gap-5 sm:grid-cols-[minmax(0,10rem)_1fr]">
          <Input
            id="details-pincode"
            label="Pincode"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pincode}
            onChange={(event) => setPincode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            error={lookupFailed || shown('pincode')}
            helperText={lookup === 'looking' ? 'Finding your area…' : place ? `${place.city}, ${place.state}` : undefined}
          />
          <Input
            id="details-address"
            label="House, street and area (optional)"
            autoComplete="street-address"
            maxLength={200}
            value={addressLine}
            onChange={(event) => setAddressLine(event.target.value)}
            helperText={isOrdering ? 'For deliveries. Never shown to anyone.' : 'Never shown to anyone.'}
          />
        </div>

        {saveError ? (
          <p role="alert" className="text-sm font-bold text-error">
            {saveError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between pt-2">
          <button
            type="button"
            onClick={onSkip}
            disabled={isSaving}
            className="min-h-[44px] px-2 text-sm font-bold text-on-surface-variant underline underline-offset-2 hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded-lg"
          >
            Skip for now
          </button>
          <Button type="submit" size="lg" isLoading={isSaving}>
            {continueLabel}
          </Button>
        </div>
      </form>
    </Card>
  );
}
