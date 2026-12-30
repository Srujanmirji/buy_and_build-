import { useEffect, useState } from 'react';
import type { UpdateProfileRequest, UserProfile } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { MATERIALS_ORDERING } from '../../../shared/lib/materials-ordering';
import { startFromPincode } from '../../../shared/stores/session.store';
import { fetchProfile, updateProfile } from '../profile.api';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { LeaveGuard } from '../../../shared/components/LeaveGuard';

/**
 * Where a signed-in user edits their own details.
 *
 * The account page previously showed a plan and a reveal history and nothing
 * that could be changed — the users table has carried a name, email, city,
 * pincode, GSTIN and notification preference all along, none of it reachable.
 *
 * The phone number is shown but not editable: it is the identity the session
 * was issued against, so changing it belongs behind a fresh OTP rather than a
 * text input. The server refuses to change it here regardless of what is sent.
 */
const DELIVERY_SPEEDS = [
  { value: 'standard', label: 'Standard' },
  { value: 'express', label: 'Express' },
  { value: 'scheduled', label: 'Scheduled slot' },
] as const;

const inputClass =
  'w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-outline-variant text-sm bg-surface-container-lowest font-medium focus:outline-none focus:ring-2 focus:ring-primary-container';

type TextField = 'fullName' | 'email' | 'city' | 'pincode' | 'addressLine' | 'gstin' | 'deliverySpeed';

export function ProfileForm() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [draft, setDraft] = useState<UpdateProfileRequest>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchProfile()
      .then((found) => {
        if (!isCurrent) return;
        setProfile(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  // The draft holds only what the user actually touched, so saving sends just
  // those fields and cannot blank anything it never showed them.
  const isDirty = Object.keys(draft).length > 0;

  const valueOf = (field: TextField): string => {
    const edited = draft[field];
    if (typeof edited === 'string') return edited;
    return (profile?.[field] as string | null | undefined) ?? '';
  };

  const set = (field: keyof UpdateProfileRequest, next: string | boolean) =>
    setDraft((current) => ({ ...current, [field]: next }));

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isDirty) return;

    setIsSaving(true);
    setError('');
    try {
      const saved = await updateProfile(draft);
      setProfile(saved);
      void startFromPincode(saved.pincode);
      setDraft({});
      setSavedAt(new Date().toLocaleTimeString('en-IN'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    // The form's own shape and height, so what follows it does not jump.
    return (
      <Card>
        <p role="status" className="sr-only">
          Loading your details…
        </p>
        <Skeleton width="40%" height="1.75rem" />
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {Array.from({ length: MATERIALS_ORDERING ? 8 : 7 }, (_, field) => (
            <Skeleton key={field} variant="rectangular" height="4.75rem" />
          ))}
        </div>
        <Skeleton variant="rectangular" height="2.75rem" width="9rem" className="mt-6" />
      </Card>
    );
  }

  if (!profile) {
    return (
      <Card>
        <p
          role="alert"
          data-testid="profile-error"
          className="text-sm font-bold text-error py-6 text-center"
        >
          {error || 'Sign in to see your profile.'}
        </p>
      </Card>
    );
  }

  return (
    <Card>
      {isDirty && <LeaveGuard />}
      <form onSubmit={handleSave} data-testid="profile-form">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading font-black text-lg text-on-surface">Your details</h2>
            <p className="text-xs text-on-surface-variant font-semibold mt-0.5">
              {MATERIALS_ORDERING
                ? 'Used for delivery, invoices and order updates.'
                : 'Owners and sellers you contact can see your name and phone number.'}
            </p>
          </div>
          {savedAt && (
            <span role="status" className="text-xs font-bold text-emerald-700">
              Saved at {savedAt}
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full name" id="fullName">
            <input
              id="fullName"
              className={inputClass}
              value={valueOf('fullName')}
              onChange={(event) => set('fullName', event.target.value)}
            />
          </Field>

          <Field
            label="Mobile number"
            id="phone"
            hint="Verified when you signed in — contact support to change it"
          >
            <input id="phone" className={`${inputClass} opacity-60`} value={profile.phone} readOnly />
          </Field>

          <Field label="Email" id="email">
            <input
              id="email"
              type="email"
              className={inputClass}
              value={valueOf('email')}
              onChange={(event) => set('email', event.target.value)}
            />
          </Field>

          <Field label="City" id="city">
            <input
              id="city"
              className={inputClass}
              value={valueOf('city')}
              onChange={(event) => set('city', event.target.value)}
            />
          </Field>

          <Field label="Pincode" id="pincode">
            <input
              id="pincode"
              inputMode="numeric"
              className={inputClass}
              value={valueOf('pincode')}
              onChange={(event) => set('pincode', event.target.value)}
            />
          </Field>

          <Field label="House, street and area" id="addressLine" hint={MATERIALS_ORDERING ? 'Optional — for deliveries. Never shown to anyone.' : 'Optional. Never shown to anyone.'}>
            <input
              id="addressLine"
              autoComplete="street-address"
              maxLength={200}
              className={inputClass}
              value={valueOf('addressLine')}
              onChange={(event) => set('addressLine', event.target.value)}
            />
          </Field>

          <Field label="GSTIN" id="gstin" hint={MATERIALS_ORDERING ? 'Optional — needed for a GST tax invoice' : 'Optional'}>
            <input
              id="gstin"
              className={inputClass}
              value={valueOf('gstin')}
              onChange={(event) => set('gstin', event.target.value.toUpperCase())}
            />
          </Field>

          {MATERIALS_ORDERING && (
            <Field label="Preferred delivery" id="deliverySpeed">
              <select
                id="deliverySpeed"
                className={inputClass}
                value={valueOf('deliverySpeed')}
                onChange={(event) => set('deliverySpeed', event.target.value)}
              >
                {DELIVERY_SPEEDS.map((speed) => (
                  <option key={speed.value} value={speed.value}>
                    {speed.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        {MATERIALS_ORDERING && (
          <label className="flex items-center gap-3 mt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.whatsappNotifications ?? profile.whatsappNotifications}
              onChange={(event) => set('whatsappNotifications', event.target.checked)}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <span className="text-sm font-semibold text-on-surface">
              Send me order updates on WhatsApp
            </span>
          </label>
        )}

        {error && (
          <p
            role="alert"
            data-testid="profile-error"
            className="mt-4 text-xs font-bold text-error bg-error-container/40 border border-error/30 rounded-xl p-3"
          >
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 mt-6">
          <Button type="submit" variant="primary" className="shrink-0" isLoading={isSaving} disabled={!isDirty} aria-describedby={isDirty ? undefined : 'profile-save-why'}>
            Save changes
          </Button>
          {!isDirty && (
            <p id="profile-save-why" className="text-xs font-medium text-on-surface-variant">
              Change something to save it.
            </p>
          )}
          {isDirty && (
            <button
              type="button"
              onClick={() => setDraft({})}
              className="min-h-11 min-w-11 text-xs font-bold text-on-surface-variant hover:underline cursor-pointer bg-transparent border-none"
            >
              Discard
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold text-on-surface">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-on-surface-variant font-medium">{hint}</p>}
    </div>
  );
}
