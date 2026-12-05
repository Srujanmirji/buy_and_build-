import { useState } from 'react';
import { Link } from 'react-router';
import type { BlockRequest, BlockedPerson, ListingReportReceipt } from '@buybuild/contracts/types';
import { blockUser, unblockUser } from '../api/blocks.api';
import { useSession } from '../stores/session.store';

export interface ReportReason<R extends string> {
  value: R;
  label: string;
  hint: string;
}

interface ReportOrBlockProps<R extends string> {
  /** What the page is, in the copy: "listing", "project", "builder", "business". */
  noun: string;
  /** Where sign-in brings the visitor back to. `#report` is added. */
  returnPath: string;
  /** Leave out where reports are not taken yet: the menu then offers blocking only. */
  report?: {
    reasons: ReportReason<R>[];
    send: (body: { reason: R; note?: string }) => Promise<ListingReportReceipt>;
  };
  /** Leave out where there is nobody to block, as on a catalogue product: the link offers reporting only. */
  block?: { from: BlockRequest['from']; ref: string; whom: string };
}

const NOTE_LIMIT = 500;

const LINK =
  'min-h-11 text-xs font-bold text-on-surface-variant underline underline-offset-2 cursor-pointer bg-transparent border-none px-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded';
const PRIMARY =
  'min-h-11 px-5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container';
const QUIET =
  'min-h-11 px-3 text-xs font-bold text-on-surface-variant bg-transparent border-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded';

type Mode = 'closed' | 'menu' | 'report' | 'block';

/**
 * "Report or block", under a page's contact details (App Review 1.2).
 *
 * Quiet on purpose: a link, not a button competing with contacting the owner.
 * Reporting tells our team; blocking only changes things between two people,
 * and the other person is never told. Each works without the other.
 */
export function ReportOrBlock<R extends string>({ noun, returnPath, report, block }: ReportOrBlockProps<R>) {
  const session = useSession();
  const [mode, setMode] = useState<Mode>('closed');
  const [reported, setReported] = useState<ListingReportReceipt['status'] | null>(null);
  const [blocked, setBlocked] = useState<BlockedPerson | null>(null);
  const [notice, setNotice] = useState('');
  const title = report && block ? 'Report or block' : report ? 'Report' : 'Block';

  if (!session) {
    return (
      <p className="mt-4 text-xs text-on-surface-variant" id="report">
        Something wrong with this {noun}?{' '}
        <Link
          to={`/auth?redirect=${encodeURIComponent(`${returnPath}#report`)}`}
          className="font-bold text-on-surface underline underline-offset-2"
        >
          Sign in to {title.toLowerCase()}
        </Link>
      </p>
    );
  }

  const status = [
    reported === 'received' ? `Thanks — our team will check this ${noun}.` : null,
    reported === 'already_reported' ? `You have already reported this ${noun}. Our team will check it.` : null,
    blocked && block ? `You blocked ${block.whom}. They are not told.` : null,
    notice || null,
  ].filter(Boolean);

  const undo = async () => {
    if (!blocked || !block) return;
    try {
      await unblockUser(blocked.id);
      setBlocked(null);
      setNotice(`Unblocked ${block.whom}.`);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Could not unblock them.');
    }
  };

  return (
    <div id="report" className="mt-4">
      {status.length > 0 ? (
        <p role="status" className="text-sm font-bold text-on-surface">
          {status.join(' ')}{' '}
          {blocked ? (
            <button type="button" onClick={() => void undo()} className={LINK}>
              Undo
            </button>
          ) : null}
        </p>
      ) : null}

      {mode === 'closed' && !(reported && (blocked || !block)) ? (
        <button
          type="button"
          onClick={() => {
            setNotice('');
            // With one of the two done, go straight to the other.
            setMode(reported || !report ? 'block' : blocked || !block ? 'report' : 'menu');
          }}
          className={LINK}
        >
          {reported ? 'Block' : (blocked || !block) && report ? 'Report' : title}
        </button>
      ) : null}

      {mode === 'menu' && report && block ? (
        <div role="group" aria-label={title} className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setMode('report')} className={PRIMARY}>
            Report this {noun}
          </button>
          <button type="button" onClick={() => setMode('block')} className={PRIMARY}>
            Block {block.whom}
          </button>
          <button type="button" onClick={() => setMode('closed')} className={QUIET}>
            Cancel
          </button>
        </div>
      ) : null}

      {mode === 'report' && report ? (
        <ReportForm
          noun={noun}
          reasons={report.reasons}
          send={report.send}
          onDone={(outcome) => {
            setReported(outcome);
            setMode('closed');
          }}
          onCancel={() => setMode('closed')}
        />
      ) : null}

      {mode === 'block' && block ? (
        <BlockConfirm
          whom={block.whom}
          request={{ from: block.from, ref: block.ref }}
          onDone={(person) => {
            setBlocked(person);
            setMode('closed');
          }}
          onCancel={() => setMode('closed')}
        />
      ) : null}
    </div>
  );
}

function BlockConfirm({
  whom,
  request,
  onDone,
  onCancel,
}: {
  whom: string;
  request: BlockRequest;
  onDone: (person: BlockedPerson) => void;
  onCancel: () => void;
}) {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setIsSending(true);
    setError('');
    try {
      onDone(await blockUser(request));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not block them.');
      setIsSending(false);
    }
  };

  return (
    <div className="mt-2 rounded-2xl border border-outline-variant p-5">
      <p className="font-heading font-black text-base text-on-surface">Block {whom}?</p>
      <p className="mt-1 text-sm text-on-surface-variant">
        They won’t be able to reveal your number or send you enquiries, and their leads leave your
        Leads. They are not told, and nothing is deleted. You can unblock them in your account.
      </p>
      {error ? (
        <p role="alert" className="text-sm font-bold text-rose-700 mt-3">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button type="button" disabled={isSending} onClick={() => void confirm()} className={PRIMARY}>
          {isSending ? 'Blocking…' : 'Block'}
        </button>
        <button type="button" onClick={onCancel} className={QUIET}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function ReportForm<R extends string>({
  noun,
  reasons,
  send,
  onDone,
  onCancel,
}: {
  noun: string;
  reasons: ReportReason<R>[];
  send: (body: { reason: R; note?: string }) => Promise<ListingReportReceipt>;
  onDone: (outcome: ListingReportReceipt['status']) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<R | ''>('');
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setError(`Choose what is wrong with this ${noun}.`);
      return;
    }
    setIsSending(true);
    setError('');
    try {
      const receipt = await send({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
      onDone(receipt.status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send your report.');
      setIsSending(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="mt-2 rounded-2xl border border-outline-variant p-5"
      noValidate
    >
      <fieldset>
        <legend className="font-heading font-black text-base text-on-surface">
          What is wrong with this {noun}?
        </legend>
        <div className="mt-3 space-y-2">
          {reasons.map((option) => (
            <label
              key={option.value}
              className="flex items-start gap-3 min-h-11 cursor-pointer rounded-xl p-2 hover:bg-surface-container"
            >
              <input
                type="radio"
                name="report-reason"
                value={option.value}
                checked={reason === option.value}
                onChange={() => setReason(option.value)}
                className="mt-1 h-4 w-4 accent-brand-ink"
              />
              <span>
                <span className="block text-sm font-bold text-on-surface">{option.label}</span>
                <span className="block text-xs text-on-surface-variant">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label htmlFor="report-note" className="block text-xs font-bold text-on-surface mt-4">
        Anything our team should know? <span className="font-medium">(optional)</span>
      </label>
      <textarea
        id="report-note"
        value={note}
        maxLength={NOTE_LIMIT}
        onChange={(event) => setNote(event.target.value)}
        rows={3}
        aria-describedby="report-note-hint"
        className="w-full mt-1 px-3 py-2 rounded-xl border border-outline-variant text-sm text-on-surface bg-surface"
      />
      <p id="report-note-hint" className="text-xs text-on-surface-variant mt-1">
        Only our team reads this. Nobody is told who reported it.
      </p>

      {error ? (
        <p role="alert" className="text-sm font-bold text-rose-700 mt-3">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button type="submit" disabled={isSending} className={PRIMARY}>
          {isSending ? 'Sending…' : 'Send report'}
        </button>
        <button type="button" onClick={onCancel} className={QUIET}>
          Cancel
        </button>
      </div>
    </form>
  );
}
