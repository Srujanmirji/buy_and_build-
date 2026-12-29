import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { SellerOrder, SellerOrderPage } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { formatINR } from '@buybuild/utils/formatters';
import { useSession } from '../../../shared/stores/session.store';
import { fetchSellerOrders, type SellerOrderStatus } from '../seller.api';

export const meta: MetaFunction = () => [{ title: 'Your orders — Buy N Build' }];

const PAGE_SIZE = 20;

/**
 * Said from the seller's side of the order. `confirmed` means paid and waiting
 * for our driver, which to a seller is simply "pack this".
 */
const STATUS_LABEL: Record<SellerOrderStatus, string> = {
  placed: 'Awaiting payment',
  confirmed: 'To pack',
  dispatched: 'Picked up',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const STATUS_STYLE: Record<SellerOrderStatus, string> = {
  placed: 'bg-slate-100 text-slate-700',
  confirmed: 'bg-amber-100 text-amber-900',
  dispatched: 'bg-sky-100 text-sky-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-slate-200 text-slate-700',
};

/** The order the tabs appear in: what needs doing first. */
const TABS: SellerOrderStatus[] = ['confirmed', 'dispatched', 'delivered', 'placed', 'cancelled'];

function isStatus(value: string | null): value is SellerOrderStatus {
  return value !== null && TABS.some((status) => status === value);
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * The orders placed with this seller.
 *
 * Status and page live in the URL, so a seller can bookmark "To pack" and a
 * reload keeps his place. There is no buyer name or phone here: the platform
 * delivers, and the seller hands the goods to our driver.
 */
export function SellerOrdersPage() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get('status');
  const status = isStatus(rawStatus) ? rawStatus : undefined;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  const [result, setResult] = useState<SellerOrderPage | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!session) {
      setIsLoading(false);
      return;
    }

    let isCurrent = true;
    setIsLoading(true);

    fetchSellerOrders({ status, page, limit: PAGE_SIZE })
      .then((found) => {
        if (!isCurrent) return;
        setResult(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (isCurrent)
          setError(cause instanceof Error ? cause.message : 'Could not load your orders.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [session, status, page]);

  const go = (next: { status?: SellerOrderStatus | null; page?: number }) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next.status !== undefined) {
          if (next.status === null) updated.delete('status');
          else updated.set('status', next.status);
          updated.delete('page');
        }
        if (next.page !== undefined) {
          if (next.page <= 1) updated.delete('page');
          else updated.set('page', String(next.page));
        }
        return updated;
      },
      { replace: next.page === undefined },
    );

  if (!session) {
    return <p className="p-8 text-sm text-on-surface-variant">Sign in to see your orders.</p>;
  }

  const lastPage = result === null ? 1 : Math.max(1, Math.ceil(result.total / result.limit));

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-on-surface">Your orders</h1>
          <p className="text-sm text-on-surface-variant">
            Pack what is marked <strong>To pack</strong>. Our driver collects it from you and
            delivers it.
          </p>
        </div>
        <Link to="/seller/materials" className="text-sm font-bold text-primary underline">
          Prices and delivery areas →
        </Link>
      </header>

      {result !== null && (
        <StatusTabs
          counts={result.counts}
          selected={status}
          onChoose={(next) => go({ status: next })}
        />
      )}

      {isLoading ? (
        <OrdersSkeleton />
      ) : error !== '' ? (
        <Card>
          <p
            role="alert"
            data-testid="seller-orders-error"
            className="text-sm font-bold text-error py-6 text-center"
          >
            {error}
          </p>
        </Card>
      ) : result === null || result.items.length === 0 ? (
        <EmptyState
          title={status === undefined ? 'No orders yet' : `Nothing under ${STATUS_LABEL[status]}`}
          description={
            status === undefined
              ? 'When a buyer orders something you sell, it appears here.'
              : 'Orders move here as they progress.'
          }
          action={
            status === undefined ? (
              <Link
                to="/seller/materials"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary"
              >
                Set prices and delivery areas
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="space-y-4" data-testid="seller-orders">
            {result.items.map((order) => (
              <li key={order.orderCode}>
                <OrderCard order={order} />
              </li>
            ))}
          </ul>

          {lastPage > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => go({ page: page - 1 })}
                className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
              >
                ← Newer
              </button>
              <span className="text-sm text-on-surface-variant tabular-nums">
                Page {page} of {lastPage}
              </span>
              <button
                type="button"
                disabled={page >= lastPage}
                onClick={() => go({ page: page + 1 })}
                className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
              >
                Older →
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function StatusTabs({
  counts,
  selected,
  onChoose,
}: {
  counts: SellerOrderPage['counts'];
  selected: SellerOrderStatus | undefined;
  onChoose: (status: SellerOrderStatus | null) => void;
}) {
  const total = TABS.reduce((sum, status) => sum + counts[status], 0);
  const options: { value: SellerOrderStatus | null; label: string; count: number }[] = [
    { value: null, label: 'All', count: total },
    ...TABS.filter((status) => counts[status] > 0 || status === selected).map((status) => ({
      value: status,
      label: STATUS_LABEL[status],
      count: counts[status],
    })),
  ];

  return (
    <div role="group" aria-label="Order status" className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isSelected = (option.value ?? undefined) === selected;
        return (
          <button
            key={option.value ?? 'all'}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChoose(option.value)}
            className={`min-h-[44px] rounded-full border px-4 text-sm font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${
              isSelected
                ? 'border-on-surface bg-on-surface text-white'
                : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            {option.label} <span className="tabular-nums">· {option.count}</span>
          </button>
        );
      })}
    </div>
  );
}

function OrderCard({ order }: { order: SellerOrder }) {
  // Only completed refunds count; the share and commission are already after them.
  const refundedPaise = order.refundedPaise ?? 0;
  const isRefunded = refundedPaise > 0;
  return (
    <Card>
      <article className="space-y-4" aria-label={`Order ${order.orderCode}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-sm font-bold text-on-surface">{order.orderCode}</p>
            <p className="text-xs text-on-surface-variant">
              Placed {formatWhen(order.placedAt)} · To {order.deliveryPincode} ·{' '}
              {order.deliverySlot}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[order.status]}`}
          >
            {STATUS_LABEL[order.status]}
          </span>
        </div>

        <table className="w-full text-sm">
          <caption className="sr-only">What to pack for {order.orderCode}</caption>
          <thead>
            <tr className="text-left text-xs text-on-surface-variant">
              <th scope="col" className="pb-1 font-bold">
                Product
              </th>
              <th scope="col" className="pb-1 font-bold text-right">
                Quantity
              </th>
              <th scope="col" className="pb-1 font-bold text-right">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.skuCode} className="border-t border-outline-variant/50">
                <td className="py-1.5">
                  <span className="font-bold text-on-surface">{item.name}</span>{' '}
                  <span className="text-xs text-on-surface-variant">{item.skuCode}</span>
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {item.quantity} {item.unit}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatINR(item.lineSubtotalPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl
          className={
            isRefunded
              ? 'grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm border-t border-outline-variant pt-3'
              : 'grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm border-t border-outline-variant pt-3'
          }
        >
          <div>
            <dt className="text-xs text-on-surface-variant">Buyer paid</dt>
            <dd className="font-bold tabular-nums">{formatINR(order.totalPaise)}</dd>
          </div>
          {isRefunded && (
            <div>
              <dt className="text-xs text-on-surface-variant">Refunded to buyer</dt>
              <dd className="font-bold tabular-nums">{formatINR(refundedPaise)}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-on-surface-variant">Our commission</dt>
            <dd className="font-bold tabular-nums">{formatINR(order.commissionPaise)}</dd>
          </div>
          <div>
            <dt className="text-xs text-on-surface-variant">Your share</dt>
            <dd className="font-extrabold text-emerald-800 tabular-nums" data-testid="seller-share">
              {formatINR(order.sellerSharePaise)}
            </dd>
            {isRefunded && (
              <dd className="text-xs text-on-surface-variant">
                {refundedPaise >= order.totalPaise ? 'Refunded in full' : 'After the refund'}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-on-surface-variant">
              {order.deliveredAt ? 'Delivered' : order.dispatchedAt ? 'Picked up' : 'Paid'}
            </dt>
            <dd className="font-bold">
              {order.deliveredAt
                ? formatWhen(order.deliveredAt)
                : order.dispatchedAt
                  ? formatWhen(order.dispatchedAt)
                  : order.paidAt
                    ? formatWhen(order.paidAt)
                    : 'Not yet'}
            </dd>
          </div>
        </dl>
      </article>
    </Card>
  );
}

function OrdersSkeleton() {
  return (
    <div role="status" aria-label="Loading your orders" className="space-y-4">
      {[0, 1, 2].map((key) => (
        <Card key={key}>
          <div className="space-y-3">
            <Skeleton width="30%" />
            <Skeleton width="60%" />
            <Skeleton variant="rectangular" height="4rem" />
          </div>
        </Card>
      ))}
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default SellerOrdersPage;
