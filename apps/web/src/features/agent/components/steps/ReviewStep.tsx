import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { submitAgentApplication } from '../../agent.api';
import { AGENCY_TYPES, toSubmitRequest, type OnboardingForm } from '../../onboarding-form';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

const AGENT_TYPE_LABELS: Record<OnboardingForm['agentType'], string> = {
  independent_agent: 'Independent agent',
  agency_owner: 'Agency owner / principal broker',
  agency_team_member: 'Agency team member',
  property_consultant: 'Property consultant',
  developer_representative: 'Developer representative',
  builder_representative: 'Builder representative',
};

interface ReviewStepProps {
  form: OnboardingForm;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onEditStep: (stepId: string) => void;
  onSubmitted: () => void;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 py-2 border-b border-slate-100 last:border-0">
      <dt className="text-xs font-bold text-slate-600">{label}</dt>
      <dd className="text-xs font-bold text-slate-900">{value}</dd>
    </div>
  );
}

export function ReviewStep({ form, onChange, onEditStep, onSubmitted }: ReviewStepProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.informationAccurate && form.termsAgreed && !isSubmitting;
  const aadhaarDigits = form.aadhaarNumber.replace(/\D/g, '');

  const handleSubmit = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await submitAgentApplication(toSubmitRequest(form));
      onSubmitted();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not submit your application.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="step-review">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 4 OF 4
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">Review &amp; submit</h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Check everything once. After you submit, our verification team reviews it and you will
          get a notification with the decision.
        </p>
      </div>

      <section aria-labelledby="review-details" className="rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-2">
          <h3 id="review-details" className="font-heading font-bold text-sm text-slate-900">
            Details
          </h3>
          <button
            type="button"
            onClick={() => onEditStep('details')}
            className="text-xs font-bold text-amber-800 underline min-h-[44px] px-2"
          >
            Edit
          </button>
        </div>
        <dl>
          <Row label="Agent type" value={AGENT_TYPE_LABELS[form.agentType]} />
          <Row label="Full name" value={form.fullName} />
          {form.displayName.trim() !== '' && <Row label="Shown on listings" value={form.displayName} />}
          <Row label="City" value={form.primaryCity} />
          {AGENCY_TYPES.has(form.agentType) && form.agencyName.trim() !== '' && (
            <Row label="Agency" value={form.agencyName} />
          )}
          {form.reraNumber.trim() !== '' && (
            <Row label="RERA" value={`${form.reraNumber.trim().toUpperCase()} (${form.reraState.trim()})`} />
          )}
          {form.yearsOfExperience !== '' && (
            <Row label="Experience" value={`${form.yearsOfExperience} years`} />
          )}
        </dl>
      </section>

      <section aria-labelledby="review-identity" className="rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-2">
          <h3 id="review-identity" className="font-heading font-bold text-sm text-slate-900">
            Identity
          </h3>
          <button
            type="button"
            onClick={() => onEditStep('identity')}
            className="text-xs font-bold text-amber-800 underline min-h-[44px] px-2"
          >
            Edit
          </button>
        </div>
        <dl>
          <Row label="Aadhaar" value={`•••• •••• ${aadhaarDigits.slice(-4)}`} />
          <Row label="PAN" value={form.panNumber.toUpperCase()} />
          <Row label="Documents" value="PAN scan uploaded" />
        </dl>
      </section>

      <fieldset className="space-y-3">
        <legend className="sr-only">Declarations</legend>
        <label className="flex items-start gap-3 text-xs font-semibold text-slate-800 cursor-pointer min-h-[44px]">
          <input
            type="checkbox"
            checked={form.informationAccurate}
            onChange={(e) => onChange({ informationAccurate: e.target.checked })}
            className="mt-0.5 w-5 h-5 accent-amber-500 shrink-0"
          />
          The details and documents I have given are mine and are accurate.
        </label>
        <label className="flex items-start gap-3 text-xs font-semibold text-slate-800 cursor-pointer min-h-[44px]">
          <input
            type="checkbox"
            checked={form.termsAgreed}
            onChange={(e) => onChange({ termsAgreed: e.target.checked })}
            className="mt-0.5 w-5 h-5 accent-amber-500 shrink-0"
          />
          <span>
            I accept the{' '}
            <Link to="/terms" className="underline font-bold">
              terms
            </Link>{' '}
            and understand rewards are paid only on listings that pass review.
          </span>
        </label>
      </fieldset>

      {error && (
        <p role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </p>
      )}

      {(!form.informationAccurate || !form.termsAgreed) && (
        <p id="submit-why" className="text-xs font-bold text-slate-600">
          Tick every box above to send your application.
        </p>
      )}

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onEditStep('identity')}
          className="text-xs font-bold min-h-[44px]"
        >
          ← Back
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={!canSubmit}
          aria-describedby={form.informationAccurate && form.termsAgreed ? undefined : 'submit-why'}
          isLoading={isSubmitting}
          onClick={handleSubmit}
          className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-8 py-2.5 rounded-xl border-none shadow-md min-h-[44px]"
        >
          Submit for verification
        </Button>
      </div>
    </div>
  );
}
