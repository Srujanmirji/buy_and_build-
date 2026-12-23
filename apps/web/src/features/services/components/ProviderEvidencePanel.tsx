import { useEffect, useId, useRef, useState } from 'react';
import type {
  ProviderCheckKind,
  ProviderVerificationCheck,
  ProviderVerificationChecks,
  ServiceProviderReviewItem,
} from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import {
  CHECK_TEXT,
  checkFileHref,
  checksForReview,
  decideCheck,
  revealIdentityReference,
} from '../../../shared/api/provider-checks.api';
import { fieldClass } from '../services.api';

const STATUS: Record<ProviderVerificationCheck['status'] | 'none', string> = {
  none: 'Not sent',
  pending: 'With our team',
  approved: 'Approved',
  rejected: 'Rejected',
};

const MIN_NOTE = 10;

/** One less piece of evidence waiting at this business, leaving the list in place under the reviewer. */
export const withOneDecided = (list: ServiceProviderReviewItem[] | null, id: string) =>
  list?.map((item) =>
    item.id === id ? { ...item, pendingCheckCount: item.pendingCheckCount - 1 } : item,
  ) ?? null;

/**
 * The evidence one business sent, for our team to approve or reject check by
 * check. The badge follows the approvals on the server; this panel never sets
 * it, and replaced the old "Evidence checked" box that set it with nothing behind it.
 */
export function ProviderEvidencePanel({
  providerId,
  businessName,
  onPendingDecided,
}: {
  providerId: string;
  businessName: string;
  /** A piece of evidence that was waiting has just been approved or rejected. */
  onPendingDecided?: () => void;
}) {
  const [summary, setSummary] = useState<ProviderVerificationChecks | null>(null);
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setFailed('');
    checksForReview(providerId)
      .then((next) => isCurrent && setSummary(next))
      .catch((cause: unknown) => {
        if (isCurrent)
          setFailed(cause instanceof Error ? cause.message : 'Could not load the evidence.');
      });
    return () => {
      isCurrent = false;
    };
  }, [providerId, attempt]);

  return (
    <section
      aria-label={`Evidence from ${businessName}`}
      className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-bold">Evidence</h4>
        {summary ? (
          <p className="text-sm font-bold">{summary.isVerified ? 'Badge on' : 'Badge off'}</p>
        ) : null}
      </div>
      {failed ? (
        <p role="alert" className="text-sm">
          {failed}{' '}
          <Button variant="ghost" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </p>
      ) : summary === null ? (
        <p className="text-sm">Loading evidence…</p>
      ) : summary.checks.length === 0 ? (
        <p className="text-sm">Nothing sent yet.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {summary.kinds.map((kind) => (
            <EvidenceRow
              key={kind}
              providerId={providerId}
              kind={kind}
              check={summary.checks.find((c) => c.kind === kind) ?? null}
              // After any decision, or a refused one: show what the server now has.
              onDecided={() => setAttempt((count) => count + 1)}
              onPendingDecided={onPendingDecided}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function EvidenceRow({
  providerId,
  kind,
  check,
  onDecided,
  onPendingDecided,
}: {
  providerId: string;
  kind: ProviderCheckKind;
  check: ProviderVerificationCheck | null;
  onDecided: () => void;
  onPendingDecided?: () => void;
}) {
  const id = useId();
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [done, setDone] = useState('');
  const doneRef = useRef<HTMLParagraphElement>(null);
  // The full PAN, only once asked for (the server logs it), and only in this row's memory.
  const [fullPan, setFullPan] = useState<string | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  // A new file means a new PAN: a number revealed for the old one must not linger.
  useEffect(() => setFullPan(null), [check?.uploadedAt]);

  const togglePan = () => {
    if (fullPan) return setFullPan(null);
    setIsRevealing(true);
    setFailure('');
    revealIdentityReference(providerId)
      .then(setFullPan)
      .catch((cause: unknown) =>
        setFailure(cause instanceof Error ? cause.message : 'Could not show the PAN.'),
      )
      .finally(() => setIsRevealing(false));
  };

  // The pressed button goes once the status changes: focus lands on what happened instead.
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const decide = (status: 'approved' | 'rejected') => {
    if (!check) return;
    const trimmed = note.trim();
    if (status === 'rejected' && trimmed.length < MIN_NOTE)
      return setFailure('Tell the owner what to fix, in at least 10 characters.');

    setIsBusy(true);
    setFailure('');
    setDone('');
    decideCheck(providerId, kind, {
      status,
      ...(status === 'rejected' ? { note: trimmed } : {}),
      // The file on screen. If the owner has sent another since, the server refuses.
      uploadedAt: check.uploadedAt,
    })
      .then(() => {
        setNote('');
        if (check.status === 'pending') onPendingDecided?.();
        setDone(status === 'approved' ? 'Approved.' : 'Rejected. The owner sees your note.');
      })
      .catch((cause: unknown) =>
        setFailure(cause instanceof Error ? cause.message : 'Could not save that.'),
      )
      .finally(() => {
        setIsBusy(false);
        onDecided();
      });
  };

  return (
    <li
      aria-labelledby={`${id}-name`}
      className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 id={`${id}-name`} className="font-bold">
          {CHECK_TEXT[kind].name}
        </h5>
        <span className="font-bold">{STATUS[check?.status ?? 'none']}</span>
      </div>
      {check ? (
        <>
          <p>
            {/* Announced when the whole PAN arrives or goes. */}
            <span className="font-mono" aria-live="polite">
              {fullPan ?? check.reference}
            </span>{' '}
            {kind === 'identity' ? (
              <button
                type="button"
                // aria-disabled, not disabled, so focus stays on the button while it loads.
                onClick={() => (isRevealing ? undefined : togglePan())}
                aria-disabled={isRevealing || undefined}
                className="min-h-[44px] font-bold text-primary underline aria-disabled:opacity-60"
              >
                {fullPan ? 'Hide PAN' : isRevealing ? 'Showing…' : 'Show full PAN'}
              </button>
            ) : null}{' '}
            ·{' '}
            <a
              className="font-bold text-primary underline"
              href={checkFileHref(providerId, kind, 'admin')}
              target="_blank"
              rel="noreferrer"
            >
              {check.fileName}
            </a>{' '}
            · sent {new Date(check.uploadedAt).toLocaleDateString('en-IN')}
          </p>
          {check.reviewerNote ? <p>Note to owner: {check.reviewerNote}</p> : null}
          <label className="block">
            Note for the owner
            <textarea
              className={fieldClass}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2000}
              rows={2}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {check.status !== 'approved' ? (
              <Button disabled={isBusy} onClick={() => decide('approved')}>
                Approve
              </Button>
            ) : null}
            {check.status !== 'rejected' ? (
              <Button variant="outline" disabled={isBusy} onClick={() => decide('rejected')}>
                Reject
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
      {failure ? <p role="alert">{failure}</p> : null}
      {done ? (
        <p ref={doneRef} tabIndex={-1} role="status" className="font-bold">
          {done}
        </p>
      ) : null}
    </li>
  );
}
