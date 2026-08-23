import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { SellerApplication, ApplicationStatus } from '../../types';
import { SELLER_SUPPORT_EMAIL, SUPPORT_PHONE } from '../../../../lib/contactDetails';

interface StatusStepProps {
  application: SellerApplication;
  onUpdateInfo?: () => void;
  onCompleteBusiness?: () => void;
}

export function StatusStep({ application, onUpdateInfo, onCompleteBusiness }: StatusStepProps) {
  const [currentStatus, setCurrentStatus] = useState<ApplicationStatus>(
    application.status === 'draft' ? 'under_review' : application.status,
  );

  const referenceId = application.referenceId || 'BNB-SELLER-2026-8891';
  const submittedDate = application.submittedAt
    ? new Date(application.submittedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Oct 24, 2026';

  return (
    <div className="space-y-6" data-testid="step-status">
      {/* Dev Testing Bar: Switch Mock Application Statuses */}
      <div className="p-3 bg-slate-100 border border-slate-300 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-700">⚙️ Dev Status Preview Simulator:</span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              'under_review',
              'more_info_required',
              'personal_approved',
              'full_approved',
              'rejected',
            ] as ApplicationStatus[]
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setCurrentStatus(st)}
              className={`px-2 py-1 rounded text-[10px] font-bold uppercase transition-colors ${
                currentStatus === st
                  ? 'bg-brand-ink text-white'
                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-200'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Main Status Container */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-8 max-w-3xl mx-auto text-left shadow-sm">
        {/* Header Header Status Card */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-900 mx-auto flex items-center justify-center text-2xl font-black shadow-inner">
            {currentStatus === 'under_review' && '⏳'}
            {currentStatus === 'more_info_required' && '⚠️'}
            {currentStatus === 'personal_approved' && '✅'}
            {currentStatus === 'full_approved' && '🎉'}
            {currentStatus === 'rejected' && '❌'}
          </div>

          <Badge variant="secondary" className="bg-amber-100 text-amber-900 font-extrabold text-xs">
            Reference ID: {referenceId}
          </Badge>

          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
            {currentStatus === 'under_review' && 'Application Under Review'}
            {currentStatus === 'more_info_required' && 'More Information Required'}
            {currentStatus === 'personal_approved' && 'Personal Verification Approved!'}
            {currentStatus === 'full_approved' && 'Full Seller Verification Approved!'}
            {currentStatus === 'rejected' && 'Application Not Approved'}
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-lg mx-auto leading-relaxed">
            {currentStatus === 'under_review' &&
              'Thank you for submitting your application to Buy & Build Construction Seller Center. Our compliance team is currently reviewing your details.'}
            {currentStatus === 'more_info_required' &&
              'Our verification team needs clarification or updated document uploads to proceed with your application.'}
            {currentStatus === 'personal_approved' &&
              'Your personal identity verification (Aadhaar & PAN) has been approved! You can now publish Property listings and offer Local Services.'}
            {currentStatus === 'full_approved' &&
              'Congratulations! Full business and bank account verification is complete. You can now sell Construction Materials, manage inventory, and list properties.'}
            {currentStatus === 'rejected' &&
              'Thank you for your interest in selling on Buy & Build. Unfortunately, we are unable to approve your application at this time.'}
          </p>
        </div>

        {/* Status Timeline */}
        <div className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
          <h3 className="font-heading font-bold text-xs text-slate-800 uppercase tracking-wider">
            Status Timeline
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 relative text-center">
            {/* Timeline Item 1: Submitted */}
            <div className="space-y-1">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white font-bold text-xs mx-auto flex items-center justify-center">
                ✓
              </div>
              <span className="text-xs font-bold text-slate-900 block">Submitted</span>
              <span className="text-[10px] text-slate-400 font-medium block">{submittedDate}</span>
            </div>

            {/* Timeline Item 2: Identity Review */}
            <div className="space-y-1">
              <div
                className={`w-7 h-7 rounded-full text-xs font-bold mx-auto flex items-center justify-center ${
                  currentStatus === 'under_review' ||
                  currentStatus === 'personal_approved' ||
                  currentStatus === 'full_approved'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 text-slate-700'
                }`}
              >
                {currentStatus === 'under_review' ||
                currentStatus === 'personal_approved' ||
                currentStatus === 'full_approved'
                  ? '✓'
                  : '2'}
              </div>
              <span className="text-xs font-bold text-slate-900 block">Identity Review</span>
              <span className="text-[10px] text-emerald-700 font-semibold block">Completed</span>
            </div>

            {/* Timeline Item 3: Business Review */}
            <div className="space-y-1">
              <div
                className={`w-7 h-7 rounded-full text-xs font-bold mx-auto flex items-center justify-center ${
                  currentStatus === 'full_approved'
                    ? 'bg-emerald-600 text-white'
                    : currentStatus === 'under_review'
                      ? 'bg-amber-400 text-brand-ink font-black ring-2 ring-amber-200'
                      : 'bg-slate-300 text-slate-700'
                }`}
              >
                {currentStatus === 'full_approved' ? '✓' : '3'}
              </div>
              <span className="text-xs font-bold text-slate-900 block">Business Review</span>
              <span className="text-[10px] text-slate-500 font-medium block">
                {currentStatus === 'full_approved' ? 'Completed' : 'In Progress'}
              </span>
            </div>

            {/* Timeline Item 4: Final Decision */}
            <div className="space-y-1">
              <div
                className={`w-7 h-7 rounded-full text-xs font-bold mx-auto flex items-center justify-center ${
                  currentStatus === 'full_approved'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-400'
                }`}
              >
                {currentStatus === 'full_approved' ? '✓' : '4'}
              </div>
              <span className="text-xs font-bold text-slate-900 block">Final Decision</span>
              <span className="text-[10px] text-slate-400 font-medium block">
                {currentStatus === 'full_approved' ? 'Approved' : 'Pending'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Banners & Dynamic Buttons */}
        {currentStatus === 'under_review' && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-semibold space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <span>ℹ️</span>
              <span>What happens next?</span>
            </div>
            <p className="leading-relaxed text-amber-900">
              The business review typically takes 1–2 business days. We will verify your GSTIN and
              registration documents. You will receive an email notification once a final decision
              has been made.
            </p>
          </div>
        )}

        {currentStatus === 'more_info_required' && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
              <span>⚠️</span>
              <span>Action Required: Update GST Certificate Copy</span>
            </div>
            <p className="text-rose-950 leading-relaxed font-medium">
              The uploaded GST certificate copy is blurry or unreadable. Please upload a clear
              PDF/image of your Form GST REG-06 certificate.
            </p>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onUpdateInfo}
              className="bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs"
            >
              Update Information Now
            </Button>
          </div>
        )}

        {currentStatus === 'personal_approved' && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <span>🔓</span>
              <span>Enabled Access Levels</span>
            </div>
            <ul className="space-y-1 font-medium text-emerald-900">
              <li>✓ Property Listings (Enabled)</li>
              <li>✓ Local Trade Services (Enabled)</li>
              <li className="text-slate-500">
                🔒 Materials Selling (Locked — Requires Business Verification)
              </li>
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/properties">
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs border-none"
                >
                  List a Property
                </Button>
              </Link>
              <Link to="/services">
                <Button variant="outline" size="sm" className="text-xs font-bold">
                  Create Service Profile
                </Button>
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={onCompleteBusiness}
                className="text-xs font-bold border-amber-500 text-amber-900 hover:bg-amber-50"
              >
                Complete Business Verification
              </Button>
            </div>
          </div>
        )}

        {currentStatus === 'full_approved' && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <span>🎉</span>
              <span>Full Seller Privileges Enabled</span>
            </div>
            <ul className="space-y-1 font-medium text-emerald-900">
              <li>✓ Sell Construction Materials (Enabled)</li>
              <li>✓ Manage Material Inventory &amp; Orders (Enabled)</li>
              <li>✓ Property &amp; Service Listings (Enabled)</li>
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/materials">
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs border-none"
                >
                  Add Material Product
                </Button>
              </Link>
              <Link to="/seller">
                <Button variant="outline" size="sm" className="text-xs font-bold">
                  Open Seller Dashboard
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Global Footer Actions */}
        <div className="flex items-center justify-between pt-6 border-t border-slate-200">
          <Link to="/">
            <Button variant="outline" size="sm" className="text-xs font-bold">
              ← Return to Marketplace
            </Button>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              alert(`Support Helpline: ${SUPPORT_PHONE}\nEmail: ${SELLER_SUPPORT_EMAIL}`)
            }
            className="text-xs font-bold"
          >
            🎧 Contact Support
          </Button>
        </div>
      </div>
    </div>
  );
}
