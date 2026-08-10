import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentReraAgencyData, AgentType, DocumentUploadMeta } from '../../types';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { DocumentUploadCard } from '../common/DocumentUploadCard';

interface ReraAgencyStepProps {
  agentType: AgentType;
  initialData: AgentReraAgencyData;
  onNext: (data: AgentReraAgencyData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const ReraAgencyStep: React.FC<ReraAgencyStepProps> = ({
  agentType,
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentReraAgencyData>(initialData);
  const [error, setError] = useState<string | null>(null);

  const isAgencyOrCorporate =
    agentType === 'agency_owner' ||
    agentType === 'agency_team_member' ||
    agentType === 'developer_representative' ||
    agentType === 'builder_representative';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.hasReraRegistration) {
      if (!formData.reraRegistrationNumber?.trim()) {
        setError('Please enter your official RERA registration number');
        return;
      }
      if (!formData.reraStateAuthority?.trim()) {
        setError('Please enter the issuing State RERA Authority');
        return;
      }
    }

    if (isAgencyOrCorporate && !formData.agencyName?.trim()) {
      setError('Please provide your Agency / Developer company name');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-rera-agency">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-slate-950 font-black mb-2">
          STEP 6 OF 9 (CONDITIONAL)
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          RERA Registration &amp; Agency Details
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Provide your official Real Estate Regulatory Authority (RERA) registration details and agency company structure.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          ⚠️ {error}
        </div>
      )}

      {/* RERA Section */}
      <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-heading font-bold text-base text-slate-900">
              State RERA Registration Status
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Registered agent badge will appear on your public profile once verified by our legal desk.
            </p>
          </div>
          <PrivacyBadge type="public" label="Public RERA Number" />
        </div>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.hasReraRegistration}
            onChange={(e) =>
              setFormData({ ...formData, hasReraRegistration: e.target.checked })
            }
            className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-800">
            I hold an active State RERA Real Estate Agent License
          </span>
        </label>

        {formData.hasReraRegistration && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t border-slate-200">
            <div className="space-y-1.5">
              <label htmlFor="rera-num" className="block text-xs font-bold text-slate-800">
                RERA Registration Number <span className="text-red-500">*</span>
              </label>
              <input
                id="rera-num"
                type="text"
                required={formData.hasReraRegistration}
                value={formData.reraRegistrationNumber || ''}
                onChange={(e) =>
                  setFormData({ ...formData, reraRegistrationNumber: e.target.value })
                }
                placeholder="e.g. A51900012984"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-mono font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rera-authority" className="block text-xs font-bold text-slate-800">
                State RERA Authority <span className="text-red-500">*</span>
              </label>
              <input
                id="rera-authority"
                type="text"
                required={formData.hasReraRegistration}
                value={formData.reraStateAuthority || ''}
                onChange={(e) =>
                  setFormData({ ...formData, reraStateAuthority: e.target.value })
                }
                placeholder="e.g. TSRERA (Telangana)"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="rera-expiry" className="block text-xs font-bold text-slate-800">
                License Expiry Date
              </label>
              <input
                id="rera-expiry"
                type="date"
                value={formData.reraExpiryDate || ''}
                onChange={(e) =>
                  setFormData({ ...formData, reraExpiryDate: e.target.value })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
              />
            </div>

            <div className="sm:col-span-2 pt-2">
              <DocumentUploadCard
                label="RERA Registration Certificate (PDF/JPG)"
                description="Upload official state RERA agent certificate"
                documentMeta={formData.reraDocument}
                onUploadSuccess={(meta: DocumentUploadMeta) =>
                  setFormData({ ...formData, reraDocument: meta })
                }
                onRemove={() => setFormData({ ...formData, reraDocument: undefined })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Conditional Agency / Company Details */}
      {isAgencyOrCorporate && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-heading font-bold text-base text-slate-900">
              Agency / Corporate Entity Details
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Registered business structure and corporate authorization.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="agency-name" className="block text-xs font-bold text-slate-800">
                Agency / Company Name <span className="text-red-500">*</span>
              </label>
              <input
                id="agency-name"
                type="text"
                required={isAgencyOrCorporate}
                value={formData.agencyName || ''}
                onChange={(e) => setFormData({ ...formData, agencyName: e.target.value })}
                placeholder="e.g. Apex Prime Realty Solutions"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="agency-type" className="block text-xs font-bold text-slate-800">
                Business Type
              </label>
              <select
                id="agency-type"
                value={formData.businessType || 'Sole Proprietorship'}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    businessType: e.target.value as AgentReraAgencyData['businessType'],
                  })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
              >
                <option value="Sole Proprietorship">Sole Proprietorship</option>
                <option value="Partnership">Partnership Firm</option>
                <option value="PVT LTD">Private Limited (PVT LTD)</option>
                <option value="LLP">Limited Liability Partnership (LLP)</option>
                <option value="Corporate">Corporate Builder / Developer</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="agency-phone" className="block text-xs font-bold text-slate-800">
                Business Phone Number
              </label>
              <input
                id="agency-phone"
                type="tel"
                value={formData.businessPhone || ''}
                onChange={(e) => setFormData({ ...formData, businessPhone: e.target.value })}
                placeholder="+91 40 4567 8900"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="agency-office" className="block text-xs font-bold text-slate-800">
                Official Office Address
              </label>
              <input
                id="agency-office"
                type="text"
                value={formData.officeAddress || ''}
                onChange={(e) => setFormData({ ...formData, officeAddress: e.target.value })}
                placeholder="Suite/Floor, Commercial Complex, Locality, City"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
              />
            </div>

            {agentType === 'agency_team_member' && (
              <div className="sm:col-span-2 pt-2">
                <DocumentUploadCard
                  label="Agency Owner Authorization Letter (PDF/JPG)"
                  description="Upload signed letter from Principal Broker authorizing your representation"
                  documentMeta={formData.authorizationDocument}
                  onUploadSuccess={(meta: DocumentUploadMeta) =>
                    setFormData({ ...formData, authorizationDocument: meta })
                  }
                  onRemove={() =>
                    setFormData({ ...formData, authorizationDocument: undefined })
                  }
                />
              </div>
            )}
          </div>
        </div>
      )}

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
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 px-8 py-2.5 rounded-xl border-none shadow-md cursor-pointer"
          >
            Continue to Public Profile Setup →
          </Button>
        </div>
      </div>
    </form>
  );
};
