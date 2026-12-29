import { useId, useState } from 'react';
import type { LedgerOrder, Refund } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { refundOrder } from '../admin.api';

/**
 * Gives money back on one order, through Cashfree.
 *
 * Two steps on purpose: a refund cannot be taken back, so the amount is shown
 * in words before it is sent. The server re-checks the amount against what is
 * left; the limit here only saves a round trip.
 */
export function RefundOrderForm({
  order,
  onClose,
  onRefunded,
}: {
  order: LedgerOrder;
  onClose: () => void;
  onRefunded: (refund: Refund) => void;
}) {
  const remainingPaise = order.totalPaise - order.refundedPaise - order.refundingPaise;
  const [rupees, setRupees] = useState((remainingPaise / 100).toFixed(2));
  const [reason, setReason] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  // Picked once per form, so a retry after a lost answer reuses it and the
  // server returns the refund already opened instead of making a second.
  const [refundId] = useState(() => `rf${crypto.randomUUID().replaceAll('-', '')}`);
  const amountId = useId();
  const reasonId = useId();
  const errorId = useId();

  const amountPaise = Math.round(Number(rupees) * 100);
  const problem =
    !Number.isFinite(amountPaise) || amountPaise <= 0
      ? 'Enter an amount above zero.'
      : amountPaise > remainingPaise
        ? `At most ${formatINR(remainingPaise)} is left to refund.`
        : reason.trim().length < 3
          ? 'Say why, in a few words. It goes in the audit log.'
          : '';

  const send = async () => {
    setIsSending(true);
    setError('');
    try {
      onRefunded(
        await refundOrder(order.orderCode, { amountPaise, reason: reason.trim(), refundId }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not refund this order.');
      setIsConfirming(false);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      className="p-4 space-y-3 bg-slate-50 rounded-xl border border-slate-200"
      aria-label={`Refund order ${order.orderCode}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (problem) return;
        if (isConfirming) void send();
        else setIsConfirming(true);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <div>
          <label htmlFor={amountId} className="block text-xs font-bold text-slate-700 mb-1">
            Amount (₹)
          </label>
          <input
            id={amountId}
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={rupees}
            disabled={isConfirming || isSending}
            onChange={(event) => setRupees(event.target.value)}
            aria-describedby={problem ? errorId : undefined}
            className="w-full min-h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
          />
        </div>
        <div>
          <label htmlFor={reasonId} className="block text-xs font-bold text-slate-700 mb-1">
            Reason
          </label>
          <input
            id={reasonId}
            type="text"
            maxLength={200}
            value={reason}
            disabled={isConfirming || isSending}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Cement arrived damaged"
            className="w-full min-h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
          />
        </div>
      </div>

      {problem && (
        <p id={errorId} className="text-xs font-semibold text-slate-600">
          {problem}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs font-bold text-rose-800">
          {error}
        </p>
      )}
      {isConfirming && !problem && (
        <p role="status" className="text-xs font-bold text-slate-900">
          Refund {formatINR(amountPaise)} to the buyer of {order.orderCode}? This cannot be undone.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={Boolean(problem)}
          aria-describedby={problem ? errorId : undefined}
          isLoading={isSending}
        >
          {isConfirming ? `Yes, refund ${formatINR(amountPaise)}` : 'Review refund'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isSending}
          onClick={isConfirming ? () => setIsConfirming(false) : onClose}
        >
          {isConfirming ? 'Back' : 'Cancel'}
        </Button>
      </div>
    </form>
  );
}

/** What to tell the admin about a refund once the server has answered. */
export function refundOutcome(refund: Refund): { tone: 'ok' | 'wait' | 'bad'; text: string } {
  if (refund.status === 'succeeded') {
    return {
      tone: 'ok',
      text: `${formatINR(refund.amountPaise)} refunded on ${refund.orderCode}.`,
    };
  }
  if (refund.status === 'pending') {
    return {
      tone: 'wait',
      text: `Cashfree is processing the ${formatINR(refund.amountPaise)} refund on ${refund.orderCode}. It settles on its own; do not refund again.`,
    };
  }
  return {
    tone: 'bad',
    text: `Cashfree refused the refund on ${refund.orderCode}: ${refund.failureReason ?? 'no reason given'}. Nothing was refunded.`,
  };
}
