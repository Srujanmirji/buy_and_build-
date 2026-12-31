import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { BlockRequest, BlockedPerson, ListingReportReceipt, ReportPageRequest } from '@buybuild/contracts/types';
import { blockUser, unblockUser } from '../api/blocks.api';
import { useSession } from '../stores/session.store';

export interface ReportReason<R extends string> {
  value: R;
  label: string;
  hint: string;
}

/** The reasons for what a person wrote: a board post, a response or a lead. */
export const CONTENT_REASONS: ReportReason<ReportPageRequest['reason']>[] = [
  { value: 'wrong_info', label: 'Wrong details', hint: 'Something in it is not true.' },
  { value: 'not_genuine', label: 'Not genuine', hint: 'It looks fake, or like a trick to get your number or money.' },
  { value: 'abusive', label: 'Abusive or spam', hint: 'Rude, threatening or spam.' },
];

interface ReportOrBlockProps<R extends string> {
  /** What the page is, in the copy: "listing", "project", "builder", "business". */
  noun: string;
  /**
   * Where sign-in brings the visitor back to. `#report` is added, so give it only
   * where this is the one control on the page. Without it, signed out shows nothing.
   */
  returnPath?: string;
  /** Says which one this is to a screen reader, where a page has several of these. */
  about?: string;
  className?: string;
  /** Leave out where reports are not taken yet: the menu then offers blocking only. */
  report?: {
    reasons: ReportReason<R>[];
    send: (body: { reason: R; note?: string }) => Promise<ListingReportReceipt>;
  };
  /** Leave out where there is nobody to block, as on a catalogue product: the link offers reporting only. */
  block?: {
    from: BlockRequest['from'];
    ref: string;
    whom: string;
    /** What this block does, where it is not the usual "their leads leave your Leads". */
    effect?: string;
    /** For a list that drops the blocked item: it shows `BlockedNotice` itself. */
    onBlocked?: (person: BlockedPerson) => void;
  };
}

const NOTE_LIMIT = 500;

const LINK =
  'min-h-11 text-xs font-bold text-on-surface-variant underline underline-offset-2 cursor-pointer bg-transparent border-none px-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded';
const PRIMARY =
  'min-h-11 px-5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container';
const QUIET =
  'min-h-11 px-3 text-xs font-bold text-on-surface-variant bg-transparent border-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded';

// Takes focus when it opens, so it shows where the keyboard is.
const PANEL =
  'mt-2 rounded-2xl border border-outline-variant p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container';

/** For a panel that replaces the button that opened it: as its `ref`, focus follows. */
export const focusOnMount = (element: HTMLElement | null) => element?.focus();

type Mode = 'closed' | 'menu' | 'report' | 'block';

/**
 * "Report or block", under a page's contact details (App Review 1.2).
 *
 * Quiet on purpose: a link, not a button competing with contacting the owner.
 * Reporting tells our team; blocking only changes things between two people,
 * and the other person is never told. Each works without the other.
 */
export function ReportOrBlock<R extends string>({
  noun,
  returnPath,
  about,
  className = 'mt-4',
  report,
  block,
}: ReportOrBlockProps<R>) {
  const session = useSession();
  const [mode, setMode] = useState<Mode>('closed');
  const [reported, setReported] = useState<ListingReportReceipt['status'] | null>(null);
  const [blocked, setBlocked] = useState<BlockedPerson | null>(null);
  const [notice, setNotice] = useState('');
  const title = report && block ? 'Report or block' : report ? 'Report' : 'Block';
  const triggerRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  // Closing a panel takes its buttons away, so each way out says where focus goes
  // next, once that is on the page. Unset, focus is left alone.
  const focusNext = useRef<'trigger' | 'status' | null>(null);
  useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    const target = next === 'trigger' ? (triggerRef.current ?? statusRef.current) : statusRef.current;
    target?.focus();
  });

  if (!session) {
    if (!returnPath) return null;
    return (
      // `!`: the property pages reset paragraph margins with a rule that outranks a plain class.
      <p className="!mt-4 text-xs text-on-surface-variant" id="report">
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

  const cancel = () => {
    focusNext.current = 'trigger';
    setMode('closed');
  };

  const undo = async () => {
    if (!blocked || !block) return;
    try {
      await unblockUser(blocked.id);
      focusNext.current = 'status';
      setBlocked(null);
      setNotice(`Unblocked ${block.whom}.`);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Could not unblock them.');
    }
  };

  return (
    <div
      id={returnPath ? 'report' : undefined}
      className={className}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && mode !== 'closed') cancel();
      }}
    >
      {status.length > 0 ? (
        <p ref={statusRef} tabIndex={-1} role="status" className="text-sm font-bold text-on-surface">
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
          ref={triggerRef}
          type="button"
          onClick={() => {
            setNotice('');
            // With one of the two done, go straight to the other.
            setMode(reported || !report ? 'block' : blocked || !block ? 'report' : 'menu');
          }}
          className={LINK}
        >
          {reported ? 'Block' : (blocked || !block) && report ? 'Report' : title}
          <About about={about} />
        </button>
      ) : null}

      {mode === 'menu' && report && block ? (
        <div
          ref={focusOnMount}
          tabIndex={-1}
          role="group"
          aria-label={about ? `${title}: ${about}` : title}
          className="mt-2 flex flex-wrap items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
        >
          <button type="button" onClick={() => setMode('report')} className={PRIMARY}>
            Report this {noun}
            <About about={about} />
          </button>
          <button type="button" onClick={() => setMode('block')} className={PRIMARY}>
            Block {block.whom}
            <About about={about} />
          </button>
          <button type="button" onClick={cancel} className={QUIET}>
            Cancel
          </button>
        </div>
      ) : null}

      {mode === 'report' && report ? (
        <ReportForm
          noun={noun}
          about={about}
          reasons={report.reasons}
          send={report.send}
          onDone={(outcome) => {
            focusNext.current = 'status';
            setReported(outcome);
            setMode('closed');
          }}
          onCancel={cancel}
        />
      ) : null}

      {mode === 'block' && block ? (
        <BlockConfirm
          whom={block.whom}
          about={about}
          effect={block.effect}
          request={{ from: block.from, ref: block.ref }}
          onDone={(person) => {
            setMode('closed');
            // The page's own `BlockedNotice` takes focus where there is one.
            if (block.onBlocked) {
              block.onBlocked(person);
              return;
            }
            focusNext.current = 'status';
            setBlocked(person);
          }}
          onCancel={cancel}
        />
      ) : null}
    </div>
  );
}

function About({ about }: { about?: string }) {
  return about ? <span className="sr-only">: {about}</span> : null;
}

/**
 * The confirmation and way back for a block whose item left the list. It takes
 * focus, because the button that was pressed went with the item.
 */
export function BlockedNotice({ blocked, whom, onUndone }: { blocked: BlockedPerson; whom: string; onUndone: () => void }) {
  const [isUndone, setIsUndone] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [isUndone]);

  const undo = async () => {
    setError('');
    try {
      await unblockUser(blocked.id);
      setIsUndone(true);
      onUndone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not unblock them.');
    }
  };

  return (
    <div>
      <p ref={ref} tabIndex={-1} role="status" className="text-sm font-bold text-on-surface">
        {isUndone ? `Unblocked ${whom}.` : `You blocked ${whom}. They are not told.`}{' '}
        {isUndone ? null : (
          <button type="button" onClick={() => void undo()} className={LINK}>
            Undo
          </button>
        )}
      </p>
      {error ? (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function BlockConfirm({
  whom,
  about,
  effect = 'They won’t be able to reveal your number or send you enquiries, and their leads leave your Leads. They are not told, and nothing is deleted. You can unblock them in your account.',
  request,
  onDone,
  onCancel,
}: {
  whom: string;
  about?: string;
  effect?: string;
  request: BlockRequest;
  onDone: (person: BlockedPerson) => void;
  onCancel: () => void;
}) {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const id = useId();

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
    <div
      ref={focusOnMount}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-effect`}
      className={PANEL}
    >
      <p id={`${id}-title`} className="font-heading font-black text-base text-on-surface">
        Block {whom}?
      </p>
      <p id={`${id}-effect`} className="mt-1 text-sm text-on-surface-variant">{effect}</p>
      {error ? (
        <p role="alert" className="text-sm font-bold text-rose-700 mt-3">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button type="button" disabled={isSending} onClick={() => void confirm()} className={PRIMARY}>
          {isSending ? 'Blocking…' : 'Block'}
          <About about={about} />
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
  about,
  reasons,
  send,
  onDone,
  onCancel,
}: {
  noun: string;
  about?: string;
  reasons: ReportReason<R>[];
  send: (body: { reason: R; note?: string }) => Promise<ListingReportReceipt>;
  onDone: (outcome: ListingReportReceipt['status']) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<R | ''>('');
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  // Several forms can be open on one page: ids and the radio group must not be shared.
  const id = useId();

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
      ref={focusOnMount}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => void handleSubmit(event)}
      className={PANEL}
      noValidate
    >
      <fieldset>
        <legend id={`${id}-title`} className="font-heading font-black text-base text-on-surface">
          What is wrong with this {noun}?
          <About about={about} />
        </legend>
        <div className="mt-3 space-y-2">
          {reasons.map((option) => (
            <label
              key={option.value}
              className="flex items-start gap-3 min-h-11 cursor-pointer rounded-xl p-2 hover:bg-surface-container"
            >
              <input
                type="radio"
                name={`${id}-reason`}
                value={option.value}
                checked={reason === option.value}
                onChange={() => setReason(option.value)}
                className="mt-1 h-4 w-4 shrink-0 accent-brand-ink"
              />
              <span>
                <span className="block text-sm font-bold text-on-surface">{option.label}</span>
                <span className="block text-xs text-on-surface-variant">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label htmlFor={`${id}-note`} className="block text-xs font-bold text-on-surface mt-4">
        Anything our team should know? <span className="font-medium">(optional)</span>
      </label>
      <textarea
        id={`${id}-note`}
        value={note}
        maxLength={NOTE_LIMIT}
        onChange={(event) => setNote(event.target.value)}
        rows={3}
        aria-describedby={`${id}-hint`}
        className="w-full mt-1 px-3 py-2 rounded-xl border border-outline-variant text-sm text-on-surface bg-surface"
      />
      <p id={`${id}-hint`} className="text-xs text-on-surface-variant mt-1">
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
          <About about={about} />
        </button>
        <button type="button" onClick={onCancel} className={QUIET}>
          Cancel
        </button>
      </div>
    </form>
  );
}
