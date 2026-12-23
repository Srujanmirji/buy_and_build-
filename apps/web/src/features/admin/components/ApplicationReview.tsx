import { useEffect, useState } from 'react';
import type { ApplicationDocument } from '@buybuild/contracts/types';

export type Decision = 'approved' | 'rejected' | 'more_info_required';

/** The wizard's own wording, so a reviewer sees what the applicant was asked for. */
const DOCUMENT_LABELS: Record<string, string> = {
  aadhaar: 'Aadhaar card',
  pan: 'PAN card',
  address_proof: 'Address proof',
  gst_certificate: 'GST certificate',
  business_proof: 'Business proof',
  bank_proof: 'Cancelled cheque',
  rera_certificate: 'RERA certificate',
  authorization_letter: 'Authorization letter',
};

export const DECIDED: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  more_info_required: 'bg-amber-50 text-amber-900 border-amber-200',
};

/**
 * The scans behind one application, and the only way to open one.
 *
 * Fetched per card rather than with the queue: a reviewer opens a handful of
 * these a day. The links go to an admin-only endpoint that streams the file —
 * nothing here holds the bytes, because an Aadhaar card in a React state tree
 * is a copy nobody decided to make.
 */
export function ApplicationDocuments({
  applicationId,
  load,
  fileUrl,
}: {
  applicationId: string;
  load: (applicationId: string) => Promise<ApplicationDocument[]>;
  fileUrl: (documentId: string) => string;
}) {
  const [documents, setDocuments] = useState<ApplicationDocument[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;

    load(applicationId)
      .then((rows) => isCurrent && setDocuments(rows))
      .catch(() => isCurrent && setFailed(true));

    return () => {
      isCurrent = false;
    };
  }, [applicationId, load]);

  if (failed) {
    return (
      <p role="alert" className="text-[11px] font-bold text-rose-700 mt-1.5">
        Could not load the documents for this application.
      </p>
    );
  }

  if (documents === null) {
    return <p className="text-[11px] text-slate-500 font-medium mt-1.5">Loading documents…</p>;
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
            href={fileUrl(document.id)}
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

/**
 * Approve, ask for more, or reject.
 *
 * Rejecting or asking for more requires a reason — the server refuses without
 * one, and the field is shown before the buttons so it does not read as
 * optional. An approval needs none.
 *
 * `canOnlyReject` is for an application waiting on its applicant: closing it is
 * the one thing left to staff if they never answer, or deleted their account.
 * A refusal from the server is shown here, on the application it is about.
 */
export function DecisionPanel({
  applicationId,
  canOnlyReject = false,
  onDecide,
}: {
  applicationId: string;
  canOnlyReject?: boolean;
  onDecide: (id: string, decision: Decision, feedback: string) => Promise<void>;
}) {
  const [feedback, setFeedback] = useState('');
  const [isDeciding, setIsDeciding] = useState(false);
  const [refusal, setRefusal] = useState('');

  const decide = async (decision: Decision) => {
    setIsDeciding(true);
    setRefusal('');
    try {
      await onDecide(applicationId, decision, feedback);
    } catch (cause) {
      setRefusal(cause instanceof Error ? cause.message : 'Could not record that decision.');
    } finally {
      setIsDeciding(false);
    }
  };

  return (
    <div className="pt-3 border-t border-slate-100 space-y-2">
      <label
        htmlFor={`feedback-${applicationId}`}
        className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
      >
        {canOnlyReject ? 'Reason (required to reject)' : 'Reason (required to reject or ask for more)'}
      </label>
      <input
        id={`feedback-${applicationId}`}
        value={feedback}
        onChange={(event) => setFeedback(event.target.value)}
        placeholder="What the applicant needs to fix"
        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300"
      />

      <div className="flex flex-wrap gap-2 pt-1">
        {!canOnlyReject && (
          <>
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void decide('approved')}
              className="min-h-[44px] px-4 py-2 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void decide('more_info_required')}
              className="min-h-[44px] px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Ask for more
            </button>
          </>
        )}
        <button
          type="button"
          disabled={isDeciding}
          onClick={() => void decide('rejected')}
          className="min-h-[44px] px-4 py-2 bg-white border border-rose-300 hover:bg-rose-50 disabled:opacity-60 text-rose-700 font-bold text-xs rounded-xl cursor-pointer"
        >
          Reject
        </button>
      </div>

      {refusal && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {refusal}
        </p>
      )}
    </div>
  );
}
