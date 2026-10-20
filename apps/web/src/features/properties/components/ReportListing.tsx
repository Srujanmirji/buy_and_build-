import { useState } from 'react';
import { Link } from 'react-router';
import type { ReportListingRequest } from '@buybuild/contracts/types';
import { reportListing } from '../../../shared/api/listings.api';
import { useSession } from '../../../shared/stores/session.store';

const REASONS: { value: ReportListingRequest['reason']; label: string; hint: string }[] = [
  {
    value: 'listed_by_broker',
    label: 'Listed by a broker',
    hint: 'It says owner, but a broker answered or asked for brokerage.',
  },
  {
    value: 'sold_or_rented',
    label: 'Already sold or rented',
    hint: 'It is no longer available.',
  },
  {
    value: 'wrong_info',
    label: 'Wrong details',
    hint: 'The price, size, photos or place do not match.',
  },
];

const NOTE_LIMIT = 500;

interface ReportListingProps {
  listingCode: string;
}

/**
 * "Report this listing", under the contact card.
 *
 * Quiet on purpose: a link, not a button that competes with contacting the
 * owner. Three reports from different people hide a listing until our team
 * checks it, so the form says what each reason means rather than inviting a
 * guess.
 */
export function ReportListing({ listingCode }: ReportListingProps) {
  const session = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState<ReportListingRequest['reason'] | ''>('');
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<'received' | 'already_reported' | null>(null);

  if (!session) {
    return (
      <p className="mt-4 text-xs text-on-surface-variant" id="report">
        Something wrong with this listing?{' '}
        <Link
          to={`/auth?redirect=${encodeURIComponent(`/properties/${listingCode}#report`)}`}
          className="font-bold text-on-surface underline underline-offset-2"
        >
          Sign in to report it
        </Link>
      </p>
    );
  }

  if (outcome) {
    return (
      <p role="status" className="mt-4 text-sm font-bold text-on-surface" id="report">
        {outcome === 'received'
          ? 'Thanks — our team will check this listing.'
          : 'You have already reported this listing. Our team will check it.'}
      </p>
    );
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        id="report"
        onClick={() => setIsOpen(true)}
        className="mt-4 min-h-11 text-xs font-bold text-on-surface-variant underline underline-offset-2 cursor-pointer bg-transparent border-none px-0"
      >
        Report this listing
      </button>
    );
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setError('Choose what is wrong with this listing.');
      return;
    }
    setIsSending(true);
    setError('');
    try {
      const receipt = await reportListing(listingCode, {
        reason,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setOutcome(receipt.status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send your report.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      id="report"
      onSubmit={(event) => void handleSubmit(event)}
      className="mt-4 rounded-2xl border border-outline-variant p-5"
      noValidate
    >
      <fieldset>
        <legend className="font-heading font-black text-base text-on-surface">
          What is wrong with this listing?
        </legend>
        <div className="mt-3 space-y-2">
          {REASONS.map((option) => (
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
        Only our team reads this. The person who posted the listing never sees who reported it.
      </p>

      {error && (
        <p role="alert" className="text-sm font-bold text-rose-700 mt-3">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button
          type="submit"
          disabled={isSending}
          className="min-h-11 px-5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none"
        >
          {isSending ? 'Sending…' : 'Send report'}
        </button>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="min-h-11 px-3 text-xs font-bold text-on-surface-variant bg-transparent border-none cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
