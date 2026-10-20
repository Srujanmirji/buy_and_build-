import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentApplication } from '../../types';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { AgentService } from '../../agent.service';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface ReviewStepProps {
  application: AgentApplication;
  onEditStep: (stepId: string) => void;
  onSubmitSuccess: () => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const ReviewStep: React.FC<ReviewStepProps> = ({
  application,
  onEditStep,
  onSubmitSuccess,
  onBack,
  onSaveDraft,
}) => {
  const [declarations, setDeclarations] = useState(application.declarations);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allDeclarationsChecked =
    declarations.informationAccurate &&
    declarations.documentsAuthorized &&
    declarations.organizationAuthorized &&
    declarations.propertyAccurate &&
    declarations.termsAgreed &&
    declarations.consentReview;

  const handleExecuteSubmit = async () => {
    setError(null);
    setIsSubmitting(true);

    try {
      await AgentService.submitApplication();
      setIsSubmitting(false);
      setShowConfirmModal(false);
      onSubmitSuccess();
    } catch (err: unknown) {
      setIsSubmitting(false);
      setShowConfirmModal(false);
      const msg = err instanceof Error ? err.message : 'Submission failed. Please try again.';
      setError(msg);
    }
  };

  return (
    <div className="space-y-8" data-testid="step-review">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 9 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Review Application &amp; Sign Declarations
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Review all submitted onboarding sections before final submission. Sensitive values are
          kept encrypted and masked (`••••`).
        </p>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl flex items-center justify-between">
          <span>
            <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
            {error}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={handleExecuteSubmit}
            className="text-xs font-bold text-rose-700 border-rose-300"
          >
            Retry Submission
          </Button>
        </div>
      )}

      <div className="space-y-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 text-sm">1. Agent Profile Type</span>
              <Badge variant="neutral" className="text-[10px] uppercase">
                {application.agentType.replace('_', ' ')}
              </Badge>
            </div>
            <button
              type="button"
              onClick={() => onEditStep('agent-type')}
              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
            >
              Edit <MarketplaceIcon name="edit" className="inline h-3.5 w-3.5 align-text-bottom" />
            </button>
          </div>
          <p className="text-xs text-slate-600 font-medium">
            Category:{' '}
            <strong className="text-slate-900 capitalize">
              {application.agentType.replace(/_/g, ' ')}
            </strong>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="font-bold text-slate-900 text-sm">
              2. Account &amp; Verification Contact
            </span>
            <button
              type="button"
              onClick={() => onEditStep('account')}
              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
            >
              Edit <MarketplaceIcon name="edit" className="inline h-3.5 w-3.5 align-text-bottom" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
            <div>
              <span className="text-slate-500 block">Full Legal Name:</span>
              <strong className="text-slate-900">{application.account.fullLegalName}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Mobile Number:</span>
              <strong className="text-slate-900">
                {application.account.mobileNumber} (Verified{' '}
                <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />)
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Email Address:</span>
              <strong className="text-slate-900">
                {application.account.emailAddress} (Verified{' '}
                <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />)
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Preferred Language:</span>
              <strong className="text-slate-900">{application.account.preferredLanguage}</strong>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 text-sm">
                3 &amp; 4. Personal &amp; Identity Verification
              </span>
              <PrivacyBadge type="private" label="Strictly Private" />
            </div>
            <button
              type="button"
              onClick={() => onEditStep('identity')}
              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
            >
              Edit <MarketplaceIcon name="edit" className="inline h-3.5 w-3.5 align-text-bottom" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
            <div>
              <span className="text-slate-500 block">Aadhaar (Encrypted):</span>
              <strong className="text-slate-900 font-mono">
                {application.identity.aadhaarNumber}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">PAN (Encrypted):</span>
              <strong className="text-slate-900 font-mono">{application.identity.panNumber}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Date of Birth (Private):</span>
              <strong className="text-slate-900">{application.personal.dateOfBirth}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Residential Address (Private):</span>
              <strong className="text-slate-900">
                {application.personal.residentialAddress}, {application.personal.city}
              </strong>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="font-bold text-slate-900 text-sm">
              5. Professional Details &amp; Localities
            </span>
            <button
              type="button"
              onClick={() => onEditStep('professional')}
              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
            >
              Edit <MarketplaceIcon name="edit" className="inline h-3.5 w-3.5 align-text-bottom" />
            </button>
          </div>
          <div className="space-y-2 text-xs font-medium">
            <p>
              Display Name:{' '}
              <strong className="text-slate-900">
                {application.professional.publicDisplayName}
              </strong>
            </p>
            <p>
              Headline:{' '}
              <strong className="text-slate-900">
                {application.professional.professionalHeadline}
              </strong>
            </p>
            <p>
              Experience:{' '}
              <strong className="text-slate-900">
                {application.professional.yearsOfExperience} Years
              </strong>
            </p>
            <div>
              <span className="text-slate-500 block mb-1">Specializations:</span>
              <div className="flex flex-wrap gap-1.5">
                {application.professional.specializations.map((spec) => (
                  <span
                    key={spec}
                    className="bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <span className="text-slate-500 block mb-1">Operating Localities:</span>
              <div className="flex flex-wrap gap-1.5">
                {application.professional.localitiesServed.map((loc) => (
                  <span
                    key={loc}
                    className="bg-slate-100 text-slate-800 text-[10px] font-bold px-2 py-0.5 rounded"
                  >
                    <MarketplaceIcon name="pin" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                    {loc}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="font-bold text-slate-900 text-sm">6. Agency Details</span>
            <button
              type="button"
              onClick={() => onEditStep('agency-details')}
              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
            >
              Edit <MarketplaceIcon name="edit" className="inline h-3.5 w-3.5 align-text-bottom" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
            {application.agencyDetails.agencyName && (
              <div>
                <span className="text-slate-500 block">Agency / Firm Name:</span>
                <strong className="text-slate-900">{application.agencyDetails.agencyName}</strong>
              </div>
            )}
            {application.agencyDetails.businessType && (
              <div>
                <span className="text-slate-500 block">Business Type:</span>
                <strong className="text-slate-900">{application.agencyDetails.businessType}</strong>
              </div>
            )}
          </div>
        </div>

        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
          <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
            Uploaded Verification Documents Summary
          </h4>
          <ul className="space-y-1.5 text-xs font-semibold text-slate-700">
            <li className="flex items-center gap-2">
              <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Aadhaar Document: {application.identity.aadhaarDocument?.fileName || 'Uploaded'}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <MarketplaceIcon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>PAN Document: {application.identity.panDocument?.fileName || 'Uploaded'}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="bg-amber-50/50 p-6 rounded-2xl border border-amber-200 space-y-4">
        <h3 className="font-heading font-bold text-base text-slate-900">
          Applicant Declarations &amp; Authorization Agreements
        </h3>

        <div className="space-y-3 text-xs">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={declarations.informationAccurate}
              onChange={(e) =>
                setDeclarations({ ...declarations, informationAccurate: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-slate-800 font-bold">
              I certify that all information submitted in this application is accurate and complete.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={declarations.documentsAuthorized}
              onChange={(e) =>
                setDeclarations({ ...declarations, documentsAuthorized: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-slate-800 font-bold">
              I am authorized to use the uploaded identity and authorization documents.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={declarations.organizationAuthorized}
              onChange={(e) =>
                setDeclarations({ ...declarations, organizationAuthorized: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-slate-800 font-bold">
              I am authorized to represent the named real estate agency / corporate developer.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={declarations.propertyAccurate}
              onChange={(e) =>
                setDeclarations({ ...declarations, propertyAccurate: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-slate-800 font-bold">
              I promise that all future property listings will contain accurate pricing, photos, and
              location data.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={declarations.termsAgreed}
              onChange={(e) => setDeclarations({ ...declarations, termsAgreed: e.target.checked })}
              className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-slate-800 font-bold">
              I agree to the Buy N Build Real Estate Agent &amp; Property Listing Code of Ethics.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={declarations.consentReview}
              onChange={(e) =>
                setDeclarations({ ...declarations, consentReview: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-slate-800 font-bold">
              I consent to identity review and background verification by Buy N Build verification
              desks.
            </span>
          </label>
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
            type="button"
            variant="primary"
            size="sm"
            disabled={!allDeclarationsChecked || isSubmitting}
            onClick={() => setShowConfirmModal(true)}
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-brand-ink px-8 py-2.5 rounded-xl border-none shadow-md cursor-pointer"
          >
            Submit Agent Application
          </Button>
        </div>
      </div>

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <MarketplaceIcon name="check" className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h3 className="font-heading font-black text-lg text-slate-900">
                Confirm Application Submission
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Are you ready to submit your Real Estate Agent application for verification? Once
                submitted, your profile enters review.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowConfirmModal(false)}
                disabled={isSubmitting}
                className="text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                onClick={handleExecuteSubmit}
                className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink"
              >
                Confirm &amp; Submit Application
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
