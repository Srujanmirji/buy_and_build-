import React, { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentAccountData } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface AccountStepProps {
  initialData: AgentAccountData;
  onNext: (data: AgentAccountData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const AccountStep: React.FC<AccountStepProps> = ({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentAccountData>(initialData);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullLegalName.trim()) {
      setError('Please enter your full legal name');
      return;
    }
    if (!formData.mobileNumber.trim()) {
      setError('Please enter a valid mobile number');
      return;
    }
    if (!formData.emailAddress.trim()) {
      setError('Please enter your primary email address');
      return;
    }
    if (!formData.termsAccepted || !formData.privacyAccepted) {
      setError('You must accept the Agent terms and Privacy policy to proceed');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-account">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 2 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Account Information &amp; Verification Contact
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Your existing Buy N Build buyer account contact details have been pre-filled below.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="account-legal-name" className="block text-xs font-bold text-slate-800">
            Full Legal Name <span className="text-red-500">*</span>
          </label>
          <input
            id="account-legal-name"
            type="text"
            required
            value={formData.fullLegalName}
            onChange={(e) => setFormData({ ...formData, fullLegalName: e.target.value })}
            placeholder="As per Government ID (PAN/Aadhaar)"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="account-mobile" className="block text-xs font-bold text-slate-800">
              Mobile Number <span className="text-red-500">*</span>
            </label>
            {formData.isMobileVerified ? (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                Verified
              </span>
            ) : (
              <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                Pending OTP
              </span>
            )}
          </div>
          <input
            id="account-mobile"
            type="tel"
            required
            value={formData.mobileNumber}
            onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="account-email" className="block text-xs font-bold text-slate-800">
              Email Address <span className="text-red-500">*</span>
            </label>
            {formData.isEmailVerified ? (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                Verified
              </span>
            ) : (
              <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                Pending Link
              </span>
            )}
          </div>
          <input
            id="account-email"
            type="email"
            required
            value={formData.emailAddress}
            onChange={(e) => setFormData({ ...formData, emailAddress: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="account-language" className="block text-xs font-bold text-slate-800">
            Preferred Communication Language
          </label>
          <select
            id="account-language"
            value={formData.preferredLanguage}
            onChange={(e) => setFormData({ ...formData, preferredLanguage: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          >
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Telugu">Telugu</option>
            <option value="Tamil">Tamil</option>
            <option value="Kannada">Kannada</option>
            <option value="Marathi">Marathi</option>
          </select>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200 space-y-3 text-xs">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.termsAccepted}
            onChange={(e) => setFormData({ ...formData, termsAccepted: e.target.checked })}
            className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
          />
          <span className="text-slate-700 font-medium leading-relaxed">
            I agree to the{' '}
            <Link
              to="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-700 font-bold underline hover:text-amber-800"
            >
              Buy N Build Real Estate Agent Terms of Service
            </Link>{' '}
            and agree to provide authentic, verified property information.
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.privacyAccepted}
            onChange={(e) => setFormData({ ...formData, privacyAccepted: e.target.checked })}
            className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
          />
          <span className="text-slate-700 font-medium leading-relaxed">
            I consent to identity document verification as described in the{' '}
            <Link
              to="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-700 font-bold underline hover:text-amber-800"
            >
              Privacy Policy
            </Link>
            , and understand that sensitive details (Aadhaar/PAN) remain encrypted &amp; private.
          </span>
        </label>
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
            Continue to Personal Info →
          </Button>
        </div>
      </div>
    </form>
  );
};
