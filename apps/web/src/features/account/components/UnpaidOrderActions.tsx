import { useEffect, useRef, useState } from 'react';
import type { Order } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { cancelOrder, startOrderPayment } from '../../../shared/api/orders.api';
import { setOrderingOpen } from '../../../shared/api/ordering.api';
import { ApiError } from '../../../shared/api/problem';
import { useIsPaymentClosed } from '../../../shared/hooks/use-materials-ordering';
import {
  confirmPaymentWithRetries,
  payWithCashfree,
  type PaymentState,
} from '../../../shared/lib/cashfree-checkout';

/**
 * "Pay now" and "Cancel order" for an order nobody has paid for.
 *
 * Before this, an order whose payment window was closed, or one placed in the
 * app, could never be paid or cancelled: it sat in the list as "Placed" for
 * ever. Nothing here decides that money moved: the server asks Cashfree.
 */

/** A placed order nobody has paid for: the only kind that can be paid now or cancelled. */
export function isAwaitingPayment(order: Order): boolean {
  return (
    order.status === 'placed' &&
    (order.paymentStatus === 'unpaid' || order.paymentStatus === 'pending')
  );
}

/** What to say when the payment window closes and the order is not paid yet. */
const AFTER_PAYMENT: Record<PaymentState, string> = {
  checking: 'Your payment is being confirmed. It will show here shortly.',
  // Only shown when the list couldn't be fetched to show it paid.
  paid: 'Payment received. It will show as paid when you reload this page.',
  unknown:
    'We could not confirm the payment yet. If money left your account, it will show here once your bank confirms it.',
  unpaid: 'No payment was taken.',
  unapplied:
    "This payment couldn't be applied to the order, so we'll refund it. You don't need to do anything.",
};

const DANGER =
  'bg-error text-on-error shadow-none hover:bg-on-error-container focus-visible:ring-error';

const messageOf = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

interface UnpaidOrderActionsProps {
  order: Order;
  /** The order as the server returned it after cancelling. */
  onCancelled: (order: Order) => void;
  /** Fetches the list again and returns it; null if it couldn't. */
  onReload: (orderCode: string) => Promise<Order[] | null>;
}

export function UnpaidOrderActions({ order, onCancelled, onReload }: UnpaidOrderActionsProps) {
  const isClosed = useIsPaymentClosed();
  const closedNoteId = `order-${order.id}-payment-closed`;
  const [isPaying, setIsPaying] = useState(false);
  // Paid, but the list couldn't be fetched to show it: never offer to pay again.
  const [isPaid, setIsPaid] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const actions = useRef<HTMLDivElement>(null);
  const hasAsked = useRef(false);

  // Closing the dialog without cancelling puts focus back where it was.
  useEffect(() => {
    if (isConfirming) {
      hasAsked.current = true;
      return;
    }
    if (hasAsked.current) {
      actions.current?.querySelector<HTMLButtonElement>('[data-cancel-order]')?.focus();
    }
  }, [isConfirming]);

  // A refusal that said ordering was closed is out of date once it opens.
  useEffect(() => {
    if (!isClosed) setError('');
  }, [isClosed]);

  const pay = async () => {
    setIsPaying(true);
    setError('');
    setNotice('');
    try {
      let intent;
      try {
        intent = await startOrderPayment(order.orderCode);
      } catch (cause) {
        // Paid already (the webhook got there first), or cancelled elsewhere:
        // the fresh list shows it, and there is nothing more to say.
        if (cause instanceof ApiError && cause.status === 409) {
          const latest = (await onReload(order.orderCode))?.find(
            (found) => found.orderCode === order.orderCode,
          );
          if (latest && !isAwaitingPayment(latest)) return;
        }
        // Closed since this page loaded: every other Pay now here goes off too.
        if (cause instanceof ApiError && cause.code === 'ORDERING_CLOSED') setOrderingOpen(false);
        // Includes a refusal the fresh list couldn't explain: the server's reason stands.
        throw cause;
      }

      const outcome = await payWithCashfree(intent);
      // The browser is leaving for Cashfree's own page; the webhook records it.
      if (outcome === 'redirected') return;

      // Even a closed popup is checked once: a buyer can pay by UPI and close
      // the window before it says so.
      const state = await confirmPaymentWithRetries(order.orderCode, outcome);
      const isRefreshed = (await onReload(order.orderCode)) !== null;
      if (state === 'paid') setIsPaid(true);
      // A refreshed paid order leaves the list's unpaid state and says so itself.
      if (state !== 'paid' || !isRefreshed) setNotice(AFTER_PAYMENT[state]);
    } catch (cause) {
      setError(messageOf(cause, 'Could not start the payment.'));
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div ref={actions} className="mt-4 pt-4 border-t border-outline-variant">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="md"
          isLoading={isPaying}
          disabled={isPaying || isPaid || isClosed}
          aria-describedby={isClosed ? closedNoteId : undefined}
          onClick={() => void pay()}
        >
          Pay now
        </Button>
        <Button
          data-cancel-order
          type="button"
          variant="outline"
          size="md"
          disabled={isPaying || isPaid}
          onClick={() => setIsConfirming(true)}
        >
          Cancel order
        </Button>
      </div>
      {isClosed && !isPaid && (
        <p id={closedNoteId} className="mt-3 text-xs font-medium text-on-surface-variant">
          You can&rsquo;t pay for this order while online ordering is closed. An order not paid
          within 3 days is cancelled.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-xs font-bold text-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs font-medium text-on-surface-variant">
          {notice}
        </p>
      )}

      {isConfirming && (
        <CancelOrderDialog
          order={order}
          onClose={() => setIsConfirming(false)}
          onCancelled={onCancelled}
          onReload={onReload}
        />
      )}
    </div>
  );
}

interface CancelOrderDialogProps {
  order: Order;
  onClose: () => void;
  onCancelled: (order: Order) => void;
  onReload: UnpaidOrderActionsProps['onReload'];
}

/** Cancelling can't be undone, so it is asked once more, with what it means. */
function CancelOrderDialog({ order, onClose, onCancelled, onReload }: CancelOrderDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState('');
  const titleId = `cancel-order-${order.id}-title`;

  useEffect(() => {
    dialog.current?.showModal();
    // The safe choice, so a stray Enter keeps the order.
    dialog.current?.querySelector<HTMLButtonElement>('[data-keep-order]')?.focus();
  }, []);

  const close = () => {
    if (!isCancelling) onClose();
  };

  const cancel = async () => {
    setIsCancelling(true);
    setError('');
    try {
      const cancelled = await cancelOrder(order.orderCode);
      onCancelled(cancelled);
    } catch (cause) {
      setError(messageOf(cause, 'Could not cancel the order.'));
      setIsCancelling(false);
      // Refused because it was paid or cancelled meanwhile: the fresh list
      // drops these buttons, and this dialog with them, and says what it is now.
      if (cause instanceof ApiError && cause.status === 409) void onReload(order.orderCode);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={() => {
        // Browsers may close a modal on a repeated Escape even when told not
        // to. While the cancel is on its way it stays open, so its answer is seen.
        if (isCancelling) dialog.current?.showModal();
        else onClose();
      }}
      onCancel={(event) => {
        // Escape closes it, unless the cancel is already on its way.
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-card-hover backdrop:bg-on-surface/50"
    >
      <div className="p-6 sm:p-8">
        <h2
          id={titleId}
          className="font-heading text-xl font-black leading-tight text-on-surface text-balance"
        >
          Cancel order {order.orderCode}?
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
          Nothing has been paid for this order, so nothing will be charged. This can’t be undone: to
          buy these materials later, place a new order.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm font-bold text-error">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            type="button"
            size="lg"
            className={`sm:flex-1 ${DANGER}`}
            isLoading={isCancelling}
            disabled={isCancelling}
            onClick={() => void cancel()}
          >
            Yes, cancel order
          </Button>
          <Button
            data-keep-order
            type="button"
            variant="ghost"
            size="lg"
            className="sm:flex-1"
            disabled={isCancelling}
            onClick={close}
          >
            Keep order
          </Button>
        </div>
      </div>
    </dialog>
  );
}
