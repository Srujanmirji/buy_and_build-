import type { SellerApplicationReview } from '@buybuild/contracts/types';
import { fetchApplicationDocuments } from '../admin.api';
import { ApplicationDocuments, DECIDED, DecisionPanel, type Decision } from './ApplicationReview';

const sellerFileUrl = (documentId: string) =>
  `/v1/admin/seller-applications/documents/${documentId}/file`;

interface SellerApplicationCardProps {
  application: SellerApplicationReview;
  onDecide: (id: string, decision: Decision, feedback: string) => Promise<void>;
}

/**
 * One seller application, and the decision on it.
 *
 * Rejecting or asking for more requires a reason — the server refuses without
 * one, and the field is shown before the buttons so it does not read as
 * optional. An approval needs none.
 *
 * Identity numbers appear as their last four digits because that is all the
 * server holds; the PAN it does hold is never sent here.
 */
export function SellerApplicationCard({ application, onDecide }: SellerApplicationCardProps) {
  const isOpen = application.status === 'submitted';

  return (
    <li className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {application.referenceNumber}
            </span>
            <span
              className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                DECIDED[application.status] ?? 'bg-amber-100 text-amber-900 border-amber-200'
              }`}
            >
              {application.status.replace(/_/g, ' ')}
            </span>
          </div>

          <p className="font-heading font-black text-base text-slate-900 mt-2">
            {application.businessName ?? 'Business not named'}
          </p>
          <p className="text-xs text-slate-600 font-semibold mt-1">
            {application.applicantName ?? 'Name not given'} · {application.applicantPhone}
            {application.primaryCity ? ` · ${application.primaryCity}` : ''}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {application.sellerTypes.join(', ') || 'No categories'}
            {application.gstin ? ` · GSTIN ${application.gstin}` : ' · No GSTIN'}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {/* Last four only — the full numbers never leave the server. */}
            {application.aadhaarLast4 ? `Aadhaar ending ${application.aadhaarLast4}` : 'No Aadhaar'}
            {application.bankAccountLast4
              ? ` · account ending ${application.bankAccountLast4}`
              : ' · no bank account'}
            {application.submittedAt
              ? ` · submitted ${new Date(application.submittedAt).toLocaleDateString('en-IN')}`
              : ''}
          </p>
          <ApplicationDocuments
            applicationId={application.id}
            load={fetchApplicationDocuments}
            fileUrl={sellerFileUrl}
          />
        </div>
      </div>

      {isOpen && <DecisionPanel applicationId={application.id} onDecide={onDecide} />}
    </li>
  );
}
