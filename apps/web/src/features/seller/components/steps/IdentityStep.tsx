import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerIdentityForm } from '../../types';
import { DocumentUpload } from '../../../../shared/components/DocumentUpload';
import { SELLER_DOCUMENTS, WIZARD_DOCUMENT_KINDS } from '../../seller.api';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface IdentityStepProps {
  initialData: SellerIdentityForm;
  onNext: (data: SellerIdentityForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerIdentityForm) => void;
}

export function IdentityStep({ initialData, onNext, onBack, onSaveDraft }: IdentityStepProps) {
  const [formData, setFormData] = useState<SellerIdentityForm>(initialData);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.fullName.trim()) errs.fullName = 'Legal name is required';
    if (!formData.dob) errs.dob = 'Date of birth is required';
    if (!formData.aadhaarNumber || formData.aadhaarNumber.length < 12) {
      errs.aadhaarNumber = 'Valid 12-digit Aadhaar number is required';
    }
    if (!formData.panNumber || formData.panNumber.length < 10) {
      errs.panNumber = 'Valid 10-character PAN number is required';
    }
    if (!formData.residentialAddress.trim()) {
      errs.residentialAddress = 'Residential address is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) {
      onNext(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-identity">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Personal Identity Verification
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Who is applying: checked against your ID before your application is approved.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Personal Details
            </h3>

            {/*
              Full legal name.
              This step validated `fullName` while offering nowhere to enter
              it — the field was missing, and the wizard only ever got past it
              because the mock application arrived pre-filled with "Robert
              Sterling". It is asked for separately from the account name
              because KYC needs the name as printed on the document, which is
              often not what someone signs up as.
            */}
            <div>
              <label htmlFor="identityFullName" className="block text-xs font-bold text-slate-800 mb-1">
                Full Name (as on Aadhaar / PAN) *
              </label>
              <Input
                id="identityFullName"
                aria-invalid={errors.fullName ? true : undefined}
                aria-describedby={errors.fullName ? 'fullName-error' : undefined}
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                placeholder="Name exactly as printed on your ID"
              />
              {errors.fullName && (
                <p id="fullName-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="dob" className="block text-xs font-bold text-slate-800 mb-1">
                Date of Birth *
              </label>
              <Input
                id="dob"
                aria-invalid={errors.dob ? true : undefined}
                aria-describedby={errors.dob ? 'dob-error' : undefined}
                type="date"
                value={formData.dob}
                onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
              />
              {errors.dob && (
                <p id="dob-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.dob}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="aadhaarNumber"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Aadhaar Number *{' '}
              </label>
              <Input
                id="aadhaarNumber"
                aria-invalid={errors.aadhaarNumber ? true : undefined}
                aria-describedby={errors.aadhaarNumber ? 'aadhaarNumber-error' : undefined}
                value={formData.aadhaarNumber}
                onChange={(e) => setFormData({ ...formData, aadhaarNumber: e.target.value })}
                placeholder="XXXX-XXXX-4921"
              />
              {errors.aadhaarNumber && (
                <p id="aadhaarNumber-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.aadhaarNumber}</p>
              )}
            </div>

            <div>
              <label htmlFor="panNumber" className="block text-xs font-bold text-slate-800 mb-1">
                PAN Number *{' '}
              </label>
              <Input
                id="panNumber"
                aria-invalid={errors.panNumber ? true : undefined}
                aria-describedby={errors.panNumber ? 'panNumber-error' : undefined}
                value={formData.panNumber}
                onChange={(e) => setFormData({ ...formData, panNumber: e.target.value })}
                placeholder="XXXXX1234X"
              />
              {errors.panNumber && (
                <p id="panNumber-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.panNumber}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="residentialAddress"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Registered Residential Address *
              </label>
              <textarea
                id="residentialAddress"
                aria-invalid={errors.residentialAddress ? true : undefined}
                aria-describedby={errors.residentialAddress ? 'residentialAddress-error' : undefined}
                rows={3}
                value={formData.residentialAddress}
                onChange={(e) => setFormData({ ...formData, residentialAddress: e.target.value })}
                placeholder="Enter full residential address as per official documents"
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              {errors.residentialAddress && (
                <p id="residentialAddress-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">
                  {errors.residentialAddress}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-950 space-y-3">
            <div className="flex items-center gap-2 font-heading font-black text-sm text-brand-ink">
              <MarketplaceIcon name="shield" className="h-4 w-4" />
              <span>How we protect this</span>
            </div>
            <p className="text-xs text-emerald-900 leading-relaxed font-medium">
              Your PAN is encrypted before we store it, and we keep only the last four digits of
              your Aadhaar number.
            </p>
            <ul className="space-y-1.5 text-xs text-emerald-800 font-semibold">
              <li className="flex items-center gap-1.5">
                <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0" />
                Only our reviewers open your PAN card
              </li>
              <li className="flex items-center gap-1.5">
                <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0" />
                Documents kept in private storage
              </li>
              <li className="flex items-center gap-1.5">
                <MarketplaceIcon name="check" className="h-3.5 w-3.5 shrink-0" />
                Every time our team opens them is logged
              </li>
            </ul>
          </div>
        </div>
      </div>

      <DocumentUpload
          api={SELLER_DOCUMENTS}
          askedElsewhere={WIZARD_DOCUMENT_KINDS}
        // No Aadhaar card image: the number's last four digits are all we keep.
        kinds={[
          { kind: 'pan', label: 'PAN card copy' },
          { kind: 'address_proof', label: 'Address proof' },
        ]}
      />

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="text-xs font-bold"
        >
          ← Back
        </Button>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSaveDraft(formData)}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
          >
            Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
