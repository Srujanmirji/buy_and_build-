import { Fragment, useEffect, useState } from 'react';
import type { AdminLedger, LedgerOrder } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchAdminLedger } from '../admin.api';
import { formatINR } from '@buybuild/utils/formatters';
import { type MarketplaceIconName, MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { RefundOrderForm, refundOutcome } from './RefundOrderForm';

/**
 * What the platform has actually collected.
 *
 * This screen showed ₹4,25,000 of "Monthly Revenue (Gold)", ₹1,12,500 of
 * "Contact Reveals (Revenue)" and four transactions from people who do not
 * exist — all typed into the markup, on the console where real withdrawals get
 * settled.
 *
 * Collected and awaiting payment are separate figures here on purpose. Adding
 * them together is what let the dashboard report ₹22,722 of order revenue when
 * nothing had been paid at all.
 */
const STATUS_STYLE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  unpaid: 'bg-slate-100 text-slate-700 border-slate-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  failed: 'bg-rose-50 text-rose-800 border-rose-200',
  refunded: 'bg-sky-50 text-sky-800 border-sky-200',
};

const OUTCOME_STYLE = {
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  wait: 'bg-amber-50 border-amber-200 text-amber-900',
  bad: 'bg-rose-50 border-rose-200 text-rose-900',
} as const;

/** Only money Cashfree collected, and not all of it already on its way back. */
function canRefund(order: LedgerOrder): boolean {
  return (
    order.paymentStatus === 'paid' &&
    order.gatewayPaymentId !== null &&
    order.refundedPaise + order.refundingPaise < order.totalPaise
  );
}

export function LedgerView() {
  const [ledger, setLedger] = useState<AdminLedger | null>(null);
  const [error, setError] = useState('');
  const [refunding, setRefunding] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ReturnType<typeof refundOutcome> | null>(null);
  // Bumped after a refund so the figures are counted again by the server.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    fetchAdminLedger()
      .then((found) => isCurrent && setLedger(found))
      .catch(
        (cause: unknown) =>
          isCurrent && setError(cause instanceof Error ? cause.message : 'Could not load the ledger.'),
      );
    return () => {
      isCurrent = false;
    };
  }, [version]);

  return (
    <div className="space-y-6" data-testid="ledger-view">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Financial ledger
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Money that has actually arrived, kept separate from money that has not.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}
        </div>
      )}

      {ledger === null && !error && (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Counting…
        </p>
      )}

      {ledger && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Metric
              label="Collected this month"
              value={formatINR(ledger.collectedThisMonthPaise)}
              note={`${formatINR(ledger.collectedPaise)} all time, across ${ledger.paidOrderCount} paid ${ledger.paidOrderCount === 1 ? 'order' : 'orders'}${ledger.refundedPaise > 0 ? `; ${formatINR(ledger.refundedPaise)} refunded` : ''}`}
              icon="rupee"
              tone="emerald"
            />
            <Metric
              label="Placed but not paid"
              value={formatINR(ledger.awaitingPaymentPaise)}
              note={`${ledger.unpaidOrderCount} ${ledger.unpaidOrderCount === 1 ? 'order' : 'orders'} — not revenue`}
              icon="clock"
              tone="amber"
            />
            <Metric
              label="Membership revenue"
              value={formatINR(ledger.membershipRevenuePaise)}
              note={
                ledger.isMembershipOnSale
                  ? 'The offer is shown, but membership cannot be bought yet'
                  : 'Membership is switched off'
              }
              icon="crown"
              tone="slate"
            />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
            <h3 className="font-heading font-extrabold text-sm text-slate-900">Contact reveals</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">
              {ledger.contactRevealsThisMonth} this month, {ledger.contactRevealsAllTime} in total.
              Reveals come out of each member&apos;s free monthly allowance, so they earn nothing
              today.
            </p>
          </div>

          <div>
            <h3 className="font-heading font-extrabold text-lg text-slate-900 mb-3">
              Recent orders
            </h3>

            {outcome && (
              <p
                role="status"
                className={`mb-3 p-3 rounded-xl border text-xs font-bold ${OUTCOME_STYLE[outcome.tone]}`}
              >
                {outcome.text}
              </p>
            )}

            {/* `relative` below keeps the hidden "Actions" heading inside the scrolling box. */}
            {ledger.recentOrders.length === 0 ? (
              <div className="py-16 text-center" data-testid="ledger-empty">
                <p className="text-sm font-bold text-slate-700">No orders yet.</p>
              </div>
            ) : (
              <div
                role="region"
                aria-label="Recent orders table"
                tabIndex={0}
                className="relative overflow-x-auto bg-white rounded-2xl border border-slate-200/90 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase tracking-wider text-slate-400 font-bold border-b border-slate-100">
                    <tr>
                      <th className="px-5 py-3">Order</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Cashfree payment</th>
                      <th className="px-5 py-3">Placed</th>
                      <th className="px-5 py-3">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger.recentOrders.map((order) => (
                      <Fragment key={order.id}>
                        <tr>
                          <td className="px-5 py-3 font-bold text-slate-900">{order.orderCode}</td>
                          <td className="px-5 py-3 font-bold text-slate-900">
                            {formatINR(order.totalPaise)}
                            {order.refundedPaise > 0 && (
                              <span className="block font-semibold text-slate-500">
                                {formatINR(order.refundedPaise)} refunded
                              </span>
                            )}
                            {order.refundingPaise > 0 && (
                              <span className="block font-semibold text-amber-800">
                                {formatINR(order.refundingPaise)} refund in progress
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                                STATUS_STYLE[order.paymentStatus] ?? STATUS_STYLE.unpaid
                              }`}
                            >
                              {order.paymentStatus}
                            </span>
                          </td>
                          <td className="px-5 py-3 font-semibold text-slate-600">
                            {order.gatewayPaymentId ?? '—'}
                          </td>
                          <td className="px-5 py-3 font-semibold text-slate-500">
                            {new Date(order.placedAt).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {canRefund(order) && refunding !== order.orderCode && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                aria-label={`Refund order ${order.orderCode}`}
                                onClick={() => {
                                  setOutcome(null);
                                  setRefunding(order.orderCode);
                                }}
                              >
                                Refund
                              </Button>
                            )}
                          </td>
                        </tr>
                        {refunding === order.orderCode && (
                          <tr>
                            <td colSpan={6} className="px-5 pb-4">
                              <RefundOrderForm
                                order={order}
                                onClose={() => setRefunding(null)}
                                onRefunded={(refund) => {
                                  setOutcome(refundOutcome(refund));
                                  setRefunding(null);
                                  setVersion((current) => current + 1);
                                }}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  note,
  icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: MarketplaceIconName;
  tone: 'emerald' | 'amber' | 'slate';
}) {
  const iconTone = {
    emerald: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    slate: 'bg-slate-100 text-slate-700',
  }[tone];

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex items-start justify-between gap-3">
      <div className="space-y-1 min-w-0">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
          {label}
        </span>
        <p className="font-heading font-black text-3xl text-slate-900">{value}</p>
        <p className="text-xs font-semibold text-slate-500">{note}</p>
      </div>
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconTone}`}
      >
        <MarketplaceIcon name={icon} className="h-5 w-5" />
      </div>
    </div>
  );
}
