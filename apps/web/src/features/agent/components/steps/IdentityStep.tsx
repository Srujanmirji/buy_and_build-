import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentIdentityData, DocumentUploadMeta } from '../../types';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { DocumentUploadCard } from '../common/DocumentUploadCard';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface IdentityStepProps {
  initialData: AgentIdentityData;
  onNext: (data: AgentIdentityData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const IdentityStep: React.FC<IdentityStepProps> = ({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentIdentityData>(initialData);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.aadhaarDocument || formData.aadhaarDocument.status !== 'uploaded') {
      setError('Please upload your Aadhaar Card document for identity verification');
      return;
    }
    if (!formData.panDocument || formData.panDocument.status !== 'uploaded') {
      setError('Please upload your PAN Card document for tax & identity compliance');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-identity">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 4 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Identity Verification &amp; Document KYC
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Upload official identity documents. In accordance with privacy rules, full document
          numbers are encrypted and masked (`••••`).
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50 p-5 rounded-2xl border border-slate-200">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="identity-aadhaar" className="block text-xs font-bold text-slate-800">
              Aadhaar Number (Masked)
            </label>
            <PrivacyBadge type="private" label="Encrypted" />
          </div>
          <input
            id="identity-aadhaar"
            type="text"
            readOnly
            value={formData.aadhaarNumber || '•••• •••• 4821'}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold bg-white text-slate-700 cursor-not-allowed"
          />
          <p className="text-[10px] text-slate-500 font-medium">
            Only the last 4 digits (`4821`) are retained for verification lookup.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="identity-pan" className="block text-xs font-bold text-slate-800">
              PAN Number (Masked)
            </label>
            <PrivacyBadge type="private" label="Encrypted" />
          </div>
          <input
            id="identity-pan"
            type="text"
            readOnly
            value={formData.panNumber || '•••••4821•'}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold bg-white text-slate-700 cursor-not-allowed"
          />
          <p className="text-[10px] text-slate-500 font-medium">
            PAN is validated against income tax verification servers.
          </p>
        </div>
      </div>

      <div className="space-y-6 pt-2">
        <h3 className="font-heading font-bold text-base text-slate-900">Required KYC Documents</h3>

        <DocumentUploadCard
          label="Aadhaar Card (Front & Back PDF/JPG)"
          description="Upload clear scanned copy of your Aadhaar card (Max 10MB)"
          documentMeta={formData.aadhaarDocument}
          onUploadSuccess={(meta: DocumentUploadMeta) =>
            setFormData({ ...formData, aadhaarDocument: meta })
          }
          onRemove={() => setFormData({ ...formData, aadhaarDocument: undefined })}
        />

        <DocumentUploadCard
          label="PAN Card (PDF/JPG)"
          description="Upload front scan of your PAN card (Max 10MB)"
          documentMeta={formData.panDocument}
          onUploadSuccess={(meta: DocumentUploadMeta) =>
            setFormData({ ...formData, panDocument: meta })
          }
          onRemove={() => setFormData({ ...formData, panDocument: undefined })}
        />

        <DocumentUploadCard
          label="Address Proof (Utility Bill / Lease Agreement - Optional)"
          description="Recent electricity bill or rental agreement if residential address differs"
          documentMeta={formData.addressProofDocument}
          onUploadSuccess={(meta: DocumentUploadMeta) =>
            setFormData({ ...formData, addressProofDocument: meta })
          }
          onRemove={() => setFormData({ ...formData, addressProofDocument: undefined })}
        />
      </div>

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
            onClick={onSaveDraft}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-8 py-2.5 rounded-xl border-none shadow-md cursor-pointer"
          >
            Continue to Professional Details →
          </Button>
        </div>
      </div>
    </form>
  );
};
