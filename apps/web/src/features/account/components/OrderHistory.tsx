import { Link } from 'react-router';
import { useCallback, useEffect, useState } from 'react';
import type { Order } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { useLatestOrderingSetting } from '../../../shared/api/ordering.api';
import { fetchMyOrders } from '../../../shared/api/orders.api';
import { formatINR } from '@buybuild/utils/formatters';
import { isAwaitingPayment, UnpaidOrderActions } from './UnpaidOrderActions';
import { RowsSkeleton } from './RowsSkeleton';

/**
 * The orders this customer has placed.
 *
 * `GET /v1/orders` has been implemented since checkout became real and nothing
 * called it: an order was priced, stored and confirmed, and then the person who
 * placed it could never look at it again. The order code they were told to
 * quote existed only in the confirmation screen they had already navigated away
 * from.
 */
const STATUS_LABEL: Record<Order['status'], string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  dispatched: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const STATUS_STYLE: Record<Order['status'], string> = {
  placed: 'bg-sky-100 text-sky-800',
  confirmed: 'bg-indigo-100 text-indigo-800',
  dispatched: 'bg-amber-100 text-amber-900',
  delivered: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-slate-200 text-slate-700',
};

/** Whether money has moved, which the order status alone doesn't say. */
const PAYMENT_LABEL: Record<Order['paymentStatus'], string> = {
  unpaid: 'Not paid',
  pending: 'Not paid',
  paid: 'Paid',
  failed: 'Payment failed',
  refunded: 'Refunded',
};

const PAYMENT_STYLE: Record<Order['paymentStatus'], string> = {
  unpaid: 'bg-amber-100 text-amber-900',
  pending: 'bg-amber-100 text-amber-900',
  paid: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-red-100 text-red-800',
  refunded: 'bg-slate-200 text-slate-700',
};

/**
 * A partial refund leaves the order paid, so the label says so and how much
 * went back. Older servers send no refundedPaise: read as none.
 */
function paymentLabel(order: Order): string {
  const refunded = order.refundedPaise ?? 0;
  if (order.paymentStatus === 'paid' && refunded > 0) return `Paid · ${formatINR(refunded)} refunded`;
  return PAYMENT_LABEL[order.paymentStatus];
}

export function OrderHistory() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [openCode, setOpenCode] = useState<string | null>(null);
  // Said aloud once an order is paid or cancelled: the buttons that had
  // focus are gone, and the change is otherwise silent.
  const [announcement, setAnnouncement] = useState('');
  const [focusCode, setFocusCode] = useState<string | null>(null);
  // Ordering may have closed or opened since this tab last heard, and Pay now follows it.
  useLatestOrderingSetting();

  const settle = useCallback((order: Order) => {
    if (isAwaitingPayment(order)) return;
    const outcome =
      order.status === 'cancelled'
        ? 'cancelled'
        : order.paymentStatus === 'paid'
          ? 'paid'
          : STATUS_LABEL[order.status].toLowerCase();
    setAnnouncement(`Order ${order.orderCode} ${outcome}.`);
    setFocusCode(order.orderCode);
  }, []);

  /** Fetches the list again. Null when it couldn't, which callers say in their own words. */
  const reload = useCallback(
    async (orderCode: string) => {
      let found: Order[];
      try {
        found = await fetchMyOrders();
      } catch {
        return null;
      }
      setOrders(found);
      const latest = found.find((order) => order.orderCode === orderCode);
      if (latest) settle(latest);
      return found;
    },
    [settle],
  );

  const replaceOrder = (updated: Order) => {
    setOrders((current) => current.map((order) => (order.id === updated.id ? updated : order)));
    settle(updated);
  };

  useEffect(() => {
    if (!focusCode) return;
    document.getElementById(`order-${focusCode}-details`)?.focus();
    setFocusCode(null);
  }, [focusCode]);

  useEffect(() => {
    let isCurrent = true;
    fetchMyOrders()
      .then((found) => {
        if (!isCurrent) return;
        setOrders(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not load your orders.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  if (isLoading) {
    return (
      <section className="space-y-3">
        <h2 className="font-heading font-black text-lg text-on-surface">Your orders</h2>
        <RowsSkeleton label="Loading your orders…" height="8rem" />
      </section>
    );
  }

  if (error) {
    return (
      <Card>
        <p
          role="alert"
          data-testid="orders-error"
          className="text-sm font-bold text-error py-6 text-center"
        >
          {error}
        </p>
      </Card>
    );
  }

  return (
    <section aria-labelledby="orders-heading" className="space-y-3">
      <h2 id="orders-heading" className="font-heading font-black text-lg text-on-surface">
        Your orders
      </h2>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {orders.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center" data-testid="orders-empty">
            No orders yet.
          </p>
          <div className="text-center">
            <Link to="/materials" className="inline-flex min-h-[44px] items-center text-sm font-bold text-primary">
              Browse materials
            </Link>
          </div>
        </Card>
      ) : (
        <ul className="space-y-3" data-testid="order-history">
          {orders.map((order) => {
            const isOpen = openCode === order.orderCode;
            const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

            return (
              <li key={order.id}>
                <Card padding="none" className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {order.orderCode}
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${STATUS_STYLE[order.status]}`}
                        >
                          {STATUS_LABEL[order.status]}
                        </span>
                        {PAYMENT_LABEL[order.paymentStatus] && (
                          <span
                            className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${PAYMENT_STYLE[order.paymentStatus]}`}
                          >
                            {paymentLabel(order)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-on-surface mt-2">
                        {order.items.length} {order.items.length === 1 ? 'product' : 'products'} ·{' '}
                        {itemCount} {itemCount === 1 ? 'unit' : 'units'}
                      </p>
                      <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                        Placed {new Date(order.placedAt).toLocaleDateString('en-IN')} · delivering
                        to {order.deliveryPincode}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-heading font-black text-lg text-on-surface block">
                        {formatINR(order.totalPaise)}
                      </span>
                      <button
                        type="button"
                        id={`order-${order.orderCode}-details`}
                        onClick={() => setOpenCode(isOpen ? null : order.orderCode)}
                        aria-expanded={isOpen}
                        className="text-xs font-bold text-primary hover:underline cursor-pointer bg-transparent border-none p-0 mt-1 min-h-11 min-w-11 text-left"
                      >
                        {isOpen ? 'Hide details' : 'View details'}
                      </button>
                    </div>
                  </div>

                  {/*
                    No order can be delivered without these digits, so they sit
                    on the card itself rather than behind "View details". Only
                    while it is on its way: before then there is nothing to read
                    out, and after delivery the code is spent.
                  */}
                  {order.status === 'dispatched' && order.deliveryCode && (
                    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-amber-900">
                        Delivery code
                      </p>
                      <p className="font-heading font-black text-3xl tracking-widest text-on-surface mt-1">
                        <span aria-hidden="true">{order.deliveryCode}</span>
                        {/* Read digit by digit, not as one large number. */}
                        <span className="sr-only">{order.deliveryCode.split('').join(' ')}</span>
                      </p>
                      <p className="text-xs font-medium text-amber-900 mt-1">
                        Read this to the driver when your materials arrive. Don't share it before
                        then.
                      </p>
                    </div>
                  )}

                  {isAwaitingPayment(order) && (
                    <UnpaidOrderActions
                      order={order}
                      onCancelled={replaceOrder}
                      onReload={reload}
                    />
                  )}

                  {isOpen && (
                    <div className="mt-4 pt-4 border-t border-outline-variant">
                      <ul className="space-y-2">
                        {order.items.map((item) => (
                          <li
                            key={item.skuCode}
                            className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                          >
                            <span className="font-semibold text-on-surface">
                              {item.name}{' '}
                              <span className="text-on-surface-variant font-medium">
                                × {item.quantity} {item.unit}
                              </span>
                            </span>
                            <span className="font-bold text-on-surface">
                              {formatINR(item.lineSubtotalPaise)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/*
                        The same breakdown the customer agreed to, from the row
                        that was stored — not recomputed from today's catalogue,
                        which would quietly rewrite an old invoice.
                      */}
                      <dl className="mt-4 pt-3 border-t border-outline-variant space-y-1.5 text-xs">
                        <Row label="Subtotal" value={formatINR(order.subtotalPaise)} />
                        <Row label="GST" value={formatINR(order.gstPaise)} />
                        <Row
                          label="Delivery"
                          value={order.deliveryPaise === 0 ? 'Free' : formatINR(order.deliveryPaise)}
                        />
                        <div className="flex justify-between pt-2 border-t border-outline-variant">
                          <dt className="font-black text-on-surface">Total</dt>
                          <dd className="font-black text-on-surface">
                            {formatINR(order.totalPaise)}
                          </dd>
                        </div>
                        {/* What was charged stays the total; what went back is said, not subtracted. */}
                        {(order.refundedPaise ?? 0) > 0 && (
                          <Row label="Refunded" value={formatINR(order.refundedPaise ?? 0)} />
                        )}
                      </dl>

                      <div className="mt-4 pt-3 border-t border-outline-variant">
                        <p className="text-[10px] font-bold text-on-surface-variant uppercase">
                          Delivering to
                        </p>
                        <p className="text-xs text-on-surface mt-1 leading-relaxed">
                          {order.deliveryName}
                          <br />
                          {order.deliveryAddress}, {order.deliveryPincode}
                          <br />
                          {order.deliverySlot}
                        </p>
                      </div>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="font-bold text-on-surface">{value}</dd>
    </div>
  );
}
