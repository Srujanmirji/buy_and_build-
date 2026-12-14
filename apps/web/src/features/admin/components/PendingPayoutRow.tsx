import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { AdminWithdrawalRequest, RevealedPayoutAccount } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { revealWithdrawalPayoutAccount } from '../../../shared/api/referral.api';
import { PAISE_PER_POINT } from '../../../shared/types/referral';

/**
 * One withdrawal waiting to be paid by bank transfer.
 *
 * The list shows who to pay, masked. The full number is fetched only when the
 * admin asks for it (the server logs each time), and held in this row's state
 * until the row goes. Marking it paid needs the bank's reference (UTR): that is
 * the proof the money left, as for seller payouts.
 */
export function PendingPayoutRow({
  withdrawal,
  busy,
  onPaid,
  onReject,
}: {
  withdrawal: AdminWithdrawalRequest;
  busy: string | null;
  onPaid: (transferReference: string) => void;
  onReject: () => void;
}) {
  const [revealed, setRevealed] = useState<RevealedPayoutAccount | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  const [revealError, setRevealError] = useState('');
  const [reference, setReference] = useState('');
  const [referenceError, setReferenceError] = useState('');
  const { payee } = withdrawal;
  const referenceId = `utr-${withdrawal.id}`;

  const reveal = async () => {
    setIsRevealing(true);
    setRevealError('');
    try {
      setRevealed(await revealWithdrawalPayoutAccount(withdrawal.id));
    } catch (cause) {
      setRevealError(cause instanceof Error ? cause.message : 'Could not show this account.');
    } finally {
      setIsRevealing(false);
    }
  };

  const markPaid = () => {
    const trimmed = reference.trim();
    if (trimmed.length < 4 || trimmed.length > 64) {
      // Rendered before focus moves, so the field is read out with its error.
      flushSync(() => setReferenceError('Enter the bank’s reference (UTR) for this transfer.'));
      document.getElementById(referenceId)?.focus();
      return;
    }
    setReferenceError('');
    onPaid(trimmed);
  };

  return (
    <li className="py-3 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-slate-800">
            {withdrawal.agentCode} — {formatINR(withdrawal.points * PAISE_PER_POINT)}
          </p>
          <p className="text-[11px] text-slate-600 font-medium">
            Requested {new Date(withdrawal.requestedAt).toLocaleDateString('en-IN')}
          </p>
          {payee ? (
            <p className="mt-1 text-xs text-slate-800">
              Pay to <span className="font-bold">{payee.accountName}</span> · account{' '}
              <span className="font-bold tabular-nums">
                {revealed ? revealed.accountNumber : `ending ${payee.accountLast4}`}
              </span>{' '}
              · IFSC <span className="font-bold">{payee.ifsc}</span>
            </p>
          ) : (
            <p className="mt-1 text-xs font-bold text-amber-800">
              No bank account on this request. Ask the agent before paying.
            </p>
          )}
          {revealError && (
            <p role="alert" className="mt-1 text-xs font-bold text-rose-800">
              {revealError}
            </p>
          )}
        </div>
        {payee && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isRevealing}
            className="min-h-[44px] text-xs font-bold"
            onClick={() => (revealed ? setRevealed(null) : void reveal())}
          >
            {revealed ? 'Hide number' : 'Show full number'}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label htmlFor={referenceId} className="block text-[11px] font-bold text-slate-800">
            Bank reference (UTR)
          </label>
          <input
            id={referenceId}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            maxLength={64}
            autoComplete="off"
            aria-invalid={referenceError ? true : undefined}
            aria-describedby={referenceError ? `${referenceId}-error` : undefined}
            className={`min-h-[44px] w-56 rounded-xl border px-3 text-sm font-semibold text-slate-900 outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/30 ${
              referenceError ? 'border-rose-500' : 'border-slate-300'
            }`}
          />
        </div>
        <Button
          variant="primary"
          size="sm"
          isLoading={busy === `paid-${withdrawal.id}`}
          onClick={markPaid}
          className="min-h-[44px] bg-emerald-600 text-white text-xs font-black rounded-xl border-none"
        >
          Mark paid
        </Button>
        <Button
          variant="outline"
          size="sm"
          isLoading={busy === `rejected-${withdrawal.id}`}
          onClick={onReject}
          className="min-h-[44px] text-xs font-black rounded-xl text-rose-700 border-rose-300"
        >
          Reject
        </Button>
      </div>
      {referenceError && (
        <p id={`${referenceId}-error`} className="text-xs font-bold text-rose-800">
          {referenceError}
        </p>
      )}
    </li>
  );
}
