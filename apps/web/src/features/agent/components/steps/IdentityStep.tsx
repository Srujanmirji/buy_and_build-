import { useCallback, useState, type FormEvent } from 'react';
import type { ApplicationDocument } from '@buybuild/contracts/types';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { DocumentUpload } from '../../../../shared/components/DocumentUpload';
import { AGENT_DOCUMENTS } from '../../agent.api';
import { aadhaarError, formatAadhaar, panError, type OnboardingForm } from '../../onboarding-form';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import { TextField } from './TextField';

// No Aadhaar card image: the number's last four digits are all we keep, and
// a copy of the card is not ours to hold (PRD.md:63, the Aadhaar Act).
const DOCUMENT_KINDS = [
  { kind: 'pan', label: 'PAN card' },
  { kind: 'address_proof', label: 'Address proof (optional)' },
  { kind: 'rera_certificate', label: 'RERA certificate (optional)' },
];

const AUTHORIZATION_LETTER = { kind: 'authorization_letter', label: 'Authorization letter (optional)' };
const COMPANY_TYPES = new Set(['builder_representative', 'developer_representative']);

const REQUIRED_KINDS = ['pan'];

interface IdentityStepProps {
  form: OnboardingForm;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onNext: () => void;
  onBack: () => void;
}

/**
 * The Aadhaar and PAN numbers, and a scan of the PAN card.
 *
 * This step used to show read-only fields with `•••• •••• 4821` already in
 * them — nobody could enter their own number — and upload boxes that reported
 * success without sending anything. Both are real now: the numbers are typed
 * and checked, and a scan only shows as sent once the server has stored it.
 */
export function IdentityStep({ form, onChange, onNext, onBack }: IdentityStepProps) {
  const [hasTried, setHasTried] = useState(false);
  const [uploadedKinds, setUploadedKinds] = useState<Set<string>>(new Set());

  const handleDocuments = useCallback(
    (documents: ApplicationDocument[]) => setUploadedKinds(new Set(documents.map((d) => d.kind))),
    [],
  );

  const kinds = COMPANY_TYPES.has(form.agentType) ? [...DOCUMENT_KINDS, AUTHORIZATION_LETTER] : DOCUMENT_KINDS;
  const aadhaar = hasTried ? aadhaarError(form.aadhaarNumber) : undefined;
  const pan = hasTried ? panError(form.panNumber) : undefined;
  const missingDocuments = REQUIRED_KINDS.filter((kind) => !uploadedKinds.has(kind));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setHasTried(true);
    if (aadhaarError(form.aadhaarNumber) || panError(form.panNumber)) return;
    if (missingDocuments.length > 0) return;
    onNext();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6" data-testid="step-identity">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 3 OF 4
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">Identity (KYC)</h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          We keep only the last 4 digits of your Aadhaar and never ask for a copy of the card.
          Your scans can be opened by our verification team and nobody else.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 bg-slate-50 p-5 rounded-2xl border border-slate-200">
        <TextField
          id="identity-aadhaar"
          label="Aadhaar number"
          inputMode="numeric"
          autoComplete="off"
          placeholder="2345 6789 0123"
          value={form.aadhaarNumber}
          error={aadhaar}
          onChange={(value) => onChange({ aadhaarNumber: formatAadhaar(value) })}
        />
        <TextField
          id="identity-pan"
          label="PAN"
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="ABCDE1234F"
          maxLength={10}
          value={form.panNumber}
          error={pan}
          onChange={(value) => onChange({ panNumber: value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
        />
      </div>

      {kinds !== DOCUMENT_KINDS && (
        <p className="text-xs text-slate-600 font-medium">
          A letter on the company letterhead saying you represent the builder
        </p>
      )}
      <DocumentUpload kinds={kinds} api={AGENT_DOCUMENTS} onDocumentsChange={handleDocuments} />

      {hasTried && missingDocuments.length > 0 && (
        <p role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> Upload
          your PAN card to continue.
        </p>
      )}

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
          Review application →
        </Button>
      </div>
    </form>
  );
}
