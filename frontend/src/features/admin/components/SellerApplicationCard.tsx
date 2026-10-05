import { useEffect, useState } from 'react';
import type { ApplicationDocument, SellerApplicationReview } from '@buybuild/contracts/types';
import { fetchApplicationDocuments } from '../admin.client';

/**
 * The scans behind this application, and the only way to open one.
 *
 * Fetched per card rather than with the queue: a reviewer opens a handful of
 * these a day, and pulling every document for every pending application to
 * render a list nobody has scrolled to is work for nothing.
 *
 * The links go to an admin-only endpoint that streams the file. Nothing here
 * holds the bytes — an Aadhaar card sitting in a React state tree is a copy
 * nobody decided to make.
 */
function ApplicationDocuments({ applicationId }: { applicationId: string }) {
  const [documents, setDocuments] = useState<ApplicationDocument[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;

    fetchApplicationDocuments(applicationId)
      .then((rows) => isCurrent && setDocuments(rows))
      .catch(() => isCurrent && setFailed(true));

    return () => {
      isCurrent = false;
    };
  }, [applicationId]);

  if (failed) {
    return (
      <p role="alert" className="text-[11px] font-bold text-rose-700 mt-1.5">
        Could not load the documents for this application.
      </p>
    );
  }

  if (documents === null) {
    return <p className="text-[11px] text-slate-400 font-medium mt-1.5">Loading documents…</p>;
  }

  if (documents.length === 0) {
    return (
      <p className="text-[11px] text-amber-700 font-bold mt-1.5" data-testid="no-documents">
        No documents uploaded — this cannot be verified yet.
      </p>
    );
  }

  return (
    <ul className="flex flex-wrap gap-2 mt-2" data-testid="application-documents">
      {documents.map((document) => (
        <li key={document.id}>
          <a
            href={`/v1/admin/seller-applications/documents/${document.id}/file`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 px-2.5 text-[11px] font-bold text-slate-700 underline"
          >
            {DOCUMENT_LABELS[document.kind] ?? document.kind}
          </a>
        </li>
      ))}
    </ul>
  );
}

interface SellerApplicationCardProps {
  application: SellerApplicationReview;
  onDecide: (
    id: string,
    decision: 'approved' | 'rejected' | 'more_info_required',
    feedback: string,
  ) => Promise<void>;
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
const DECIDED: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  more_info_required: 'bg-amber-50 text-amber-900 border-amber-200',
};

/** The wizard's own wording, so a reviewer sees what the applicant was asked for. */
const DOCUMENT_LABELS: Record<string, string> = {
  aadhaar: 'Aadhaar card',
  pan: 'PAN card',
  address_proof: 'Address proof',
  gst_certificate: 'GST certificate',
  business_proof: 'Business proof',
  bank_proof: 'Cancelled cheque',
};

export function SellerApplicationCard({ application, onDecide }: SellerApplicationCardProps) {
  const [feedback, setFeedback] = useState('');
  const [isDeciding, setIsDeciding] = useState(false);

  const isOpen = application.status === 'submitted';

  const decide = async (decision: 'approved' | 'rejected' | 'more_info_required') => {
    setIsDeciding(true);
    try {
      await onDecide(application.id, decision, feedback);
    } finally {
      setIsDeciding(false);
    }
  };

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
          <ApplicationDocuments applicationId={application.id} />
        </div>
      </div>

      {isOpen && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <label
            htmlFor={`feedback-${application.id}`}
            className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block"
          >
            Reason (required to reject or ask for more)
          </label>
          <input
            id={`feedback-${application.id}`}
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            placeholder="What the applicant needs to fix"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void decide('approved')}
              className="px-4 py-2 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void decide('more_info_required')}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Ask for more
            </button>
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void decide('rejected')}
              className="px-4 py-2 bg-white border border-rose-300 hover:bg-rose-50 disabled:opacity-60 text-rose-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Reject
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
