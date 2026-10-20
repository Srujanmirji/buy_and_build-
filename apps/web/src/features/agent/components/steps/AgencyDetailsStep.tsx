import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentAgencyData, AgentType, DocumentUploadMeta } from '../../types';
import { DocumentUploadCard } from '../common/DocumentUploadCard';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface AgencyDetailsStepProps {
  agentType: AgentType;
  initialData: AgentAgencyData;
  onNext: (data: AgentAgencyData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const AgencyDetailsStep: React.FC<AgencyDetailsStepProps> = ({
  agentType,
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentAgencyData>(initialData);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!formData.agencyName?.trim()) {
      setError('Please provide your agency or company name');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-agency-details">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 6 OF 9 (CONDITIONAL)
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">Agency Details</h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Provide your registered business details and authorization documents.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="agency-name" className="block text-xs font-bold text-slate-800">
              Agency / Company Name <span className="text-red-500">*</span>
            </label>
            <input
              id="agency-name"
              type="text"
              required
              value={formData.agencyName || ''}
              onChange={(event) => setFormData({ ...formData, agencyName: event.target.value })}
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
              onChange={(event) =>
                setFormData({
                  ...formData,
                  businessType: event.target.value as AgentAgencyData['businessType'],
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
              onChange={(event) => setFormData({ ...formData, businessPhone: event.target.value })}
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
              onChange={(event) => setFormData({ ...formData, officeAddress: event.target.value })}
              placeholder="Suite/Floor, Commercial Complex, Locality, City"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          {agentType === 'agency_team_member' && (
            <div className="sm:col-span-2 pt-2">
              <DocumentUploadCard
                label="Agency Owner Authorization Letter (PDF/JPG)"
                description="Upload a signed letter authorizing your representation"
                documentMeta={formData.authorizationDocument}
                onUploadSuccess={(meta: DocumentUploadMeta) =>
                  setFormData({ ...formData, authorizationDocument: meta })
                }
                onRemove={() => setFormData({ ...formData, authorizationDocument: undefined })}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="text-xs font-bold">
          ← Back
        </Button>
        <div className="flex gap-3">
          <Button type="button" variant="outline" size="sm" onClick={onSaveDraft} className="text-xs font-bold">
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-8 py-2.5 rounded-xl border-none shadow-md cursor-pointer"
          >
            Continue to Public Profile Setup →
          </Button>
        </div>
      </div>
    </form>
  );
};
