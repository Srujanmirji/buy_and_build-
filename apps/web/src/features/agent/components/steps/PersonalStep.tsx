import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentPersonalData } from '../../types';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface PersonalStepProps {
  initialData: AgentPersonalData;
  onNext: (data: AgentPersonalData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const PersonalStep: React.FC<PersonalStepProps> = ({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentPersonalData>(initialData);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullLegalName.trim()) {
      setError('Please enter full legal name');
      return;
    }
    if (!formData.dateOfBirth) {
      setError('Please provide date of birth');
      return;
    }
    if (!formData.residentialAddress.trim()) {
      setError('Please enter residential address');
      return;
    }
    if (!formData.city.trim() || !formData.pincode.trim()) {
      setError('Please enter city and valid pincode');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-personal">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 3 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Personal Information (Verification Data)
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Personal identity details are used strictly for background verification and will never be
          rendered publicly.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <label htmlFor="personal-name" className="block text-xs font-bold text-slate-800">
              Full Legal Name <span className="text-red-500">*</span>
            </label>
            <PrivacyBadge type="private" label="Verification Only" />
          </div>
          <input
            id="personal-name"
            type="text"
            required
            value={formData.fullLegalName}
            onChange={(e) => setFormData({ ...formData, fullLegalName: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="personal-dob" className="block text-xs font-bold text-slate-800">
              Date of Birth <span className="text-red-500">*</span>
            </label>
            <PrivacyBadge type="private" label="Never Shown Publicly" />
          </div>
          <input
            id="personal-dob"
            type="date"
            required
            value={formData.dateOfBirth}
            onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="personal-lang" className="block text-xs font-bold text-slate-800">
              Communication Language
            </label>
            <PrivacyBadge type="public" label="Visible on Profile" />
          </div>
          <select
            id="personal-lang"
            value={formData.communicationLanguage}
            onChange={(e) => setFormData({ ...formData, communicationLanguage: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          >
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Telugu">Telugu</option>
            <option value="Tamil">Tamil</option>
            <option value="Kannada">Kannada</option>
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <label htmlFor="personal-address" className="block text-xs font-bold text-slate-800">
              Residential Address <span className="text-red-500">*</span>
            </label>
            <PrivacyBadge type="private" label="Strictly Private" />
          </div>
          <textarea
            id="personal-address"
            required
            rows={2}
            value={formData.residentialAddress}
            onChange={(e) => setFormData({ ...formData, residentialAddress: e.target.value })}
            placeholder="House/Flat No., Building Name, Street"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="personal-city" className="block text-xs font-bold text-slate-800">
            City <span className="text-red-500">*</span>
          </label>
          <input
            id="personal-city"
            type="text"
            required
            value={formData.city}
            onChange={(e) => setFormData({ ...formData, city: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="personal-state" className="block text-xs font-bold text-slate-800">
            State <span className="text-red-500">*</span>
          </label>
          <input
            id="personal-state"
            type="text"
            required
            value={formData.state}
            onChange={(e) => setFormData({ ...formData, state: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="personal-pincode" className="block text-xs font-bold text-slate-800">
            PIN Code <span className="text-red-500">*</span>
          </label>
          <input
            id="personal-pincode"
            type="text"
            required
            maxLength={6}
            value={formData.pincode}
            onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>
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
            Continue to Identity Verification →
          </Button>
        </div>
      </div>
    </form>
  );
};
