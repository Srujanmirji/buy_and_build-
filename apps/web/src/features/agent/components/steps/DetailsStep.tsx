import { useState, type FormEvent } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { AGENCY_TYPES, detailsErrors, type OnboardingForm } from '../../onboarding-form';
import { TextField } from './TextField';

interface DetailsStepProps {
  form: OnboardingForm;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onNext: () => void;
  onBack: () => void;
}

export function DetailsStep({ form, onChange, onNext, onBack }: DetailsStepProps) {
  const [hasTried, setHasTried] = useState(false);
  const errors = hasTried ? detailsErrors(form) : {};
  const isAgency = AGENCY_TYPES.has(form.agentType);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setHasTried(true);
    if (Object.keys(detailsErrors(form)).length === 0) onNext();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6" data-testid="step-details">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 2 OF 4
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">Your details</h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          We check your name against your PAN card, so write it the same way.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <TextField
          id="agent-full-name"
          label="Full name (as on PAN)"
          autoComplete="name"
          value={form.fullName}
          error={errors.fullName}
          onChange={(fullName) => onChange({ fullName })}
        />
        <TextField
          id="agent-display-name"
          label="Name shown on your listings (optional)"
          hint="Leave blank to use your full name."
          value={form.displayName}
          onChange={(displayName) => onChange({ displayName })}
        />
        <TextField
          id="agent-city"
          label="City you work in"
          autoComplete="address-level2"
          value={form.primaryCity}
          error={errors.primaryCity}
          onChange={(primaryCity) => onChange({ primaryCity })}
        />
        <TextField
          id="agent-experience"
          label="Years of experience (optional)"
          inputMode="numeric"
          value={form.yearsOfExperience}
          error={errors.yearsOfExperience}
          onChange={(value) => onChange({ yearsOfExperience: value.replace(/\D/g, '').slice(0, 2) })}
        />
        <TextField
          id="agent-rera-number"
          label="RERA registration number (optional)"
          hint="As on your RERA agent certificate. Our team checks it on the state register."
          autoCapitalize="characters"
          maxLength={60}
          value={form.reraNumber}
          error={errors.reraNumber}
          onChange={(reraNumber) => onChange({ reraNumber })}
        />
        <TextField
          id="agent-rera-state"
          label="RERA state"
          hint="The state whose register lists the number."
          autoComplete="address-level1"
          maxLength={60}
          value={form.reraState}
          error={errors.reraState}
          onChange={(reraState) => onChange({ reraState })}
        />
        {isAgency && (
          <TextField
            id="agent-agency"
            label="Agency or company name (optional)"
            autoComplete="organization"
            value={form.agencyName}
            onChange={(agencyName) => onChange({ agencyName })}
          />
        )}
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="text-xs font-bold min-h-[44px]">
          ← Back
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-8 py-2.5 rounded-xl border-none shadow-md min-h-[44px]"
        >
          Continue to identity →
        </Button>
      </div>
    </form>
  );
}
