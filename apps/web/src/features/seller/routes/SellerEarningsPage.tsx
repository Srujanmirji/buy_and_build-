import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { SellerStatement, SellerStatementEntry } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { formatINR } from '@buybuild/utils/formatters';
import { useSession } from '../../../shared/stores/session.store';
import { fetchSellerStatement } from '../seller.api';

export const meta: MetaFunction = () => [{ title: 'Your earnings — Buy N Build' }];

const PAGE_SIZE = 20;

/** Said from the seller's side. A kind not listed here is shown by its own name. */
const ENTRY_LABEL: Record<string, string> = {
  sale: 'Sale',
  refund: 'Refund',
  payout: 'Paid to your bank',
  adjustment: 'Correction',
};

function entryLabel(entryType: string): string {
  const known = ENTRY_LABEL[entryType];
  if (known !== undefined) return known;
  const words = entryType.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Money in and out, with its direction said in the sign rather than colour alone. */
function signed(paise: number): string {
  return `${paise < 0 ? '−' : '+'}${formatINR(Math.abs(paise))}`;
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * What this seller is owed and what has been paid to them.
 *
 * The page lives in the URL, so a reload keeps the seller's place. The
 * figures are the ones the admin settles up from, worked out the same way.
 */
export function SellerEarningsPage() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  const [result, setResult] = useState<SellerStatement | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!session) {
      setIsLoading(false);
      return;
    }

    let isCurrent = true;
    setIsLoading(true);

    fetchSellerStatement({ page, limit: PAGE_SIZE })
      .then((found) => {
        if (!isCurrent) return;
        setResult(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (isCurrent)
          setError(cause instanceof Error ? cause.message : 'Could not load your earnings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [session, page]);

  const goTo = (next: number) =>
    setParams((current) => {
      const updated = new URLSearchParams(current);
      if (next <= 1) updated.delete('page');
      else updated.set('page', String(next));
      return updated;
    });

  if (!session) {
    return <p className="p-8 text-sm text-on-surface-variant">Sign in to see your earnings.</p>;
  }

  const lastPage = result === null ? 1 : Math.max(1, Math.ceil(result.total / result.limit));

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-on-surface">Your earnings</h1>
          <p className="text-sm text-on-surface-variant">
            Money from an order is held for a few days after delivery, then paid to your bank.
          </p>
        </div>
        <Link to="/seller/orders" className="text-sm font-bold text-primary underline">
          Your orders →
        </Link>
      </header>

      {error !== '' ? (
        <Card>
          <p role="alert" className="text-sm font-bold text-error py-6 text-center">
            {error}
          </p>
        </Card>
      ) : result === null ? (
        isLoading && <EarningsSkeleton />
      ) : (
        // Kept on screen while the next page loads, so the pager keeps
        // keyboard focus instead of it falling back to the top of the page.
        <div aria-busy={isLoading} className="space-y-6">
          <Summary statement={result} />

          {result.total === 0 ? (
            <EmptyState
              title="Nothing earned yet"
              description="When a buyer pays for something you sell, it appears here."
              action={
                <Link
                  to="/seller/materials"
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary"
                >
                  Set prices and delivery areas
                </Link>
              }
            />
          ) : result.items.length === 0 ? (
            <Card>
              <p className="py-6 text-center text-sm text-on-surface-variant">
                There is no page {page}.{' '}
                <button
                  type="button"
                  onClick={() => goTo(1)}
                  className="min-h-[44px] font-bold text-primary underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  See your latest entries
                </button>
              </p>
            </Card>
          ) : (
            <Entries items={result.items} />
          )}

          {lastPage > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between gap-3">
              <button
                type="button"
                // aria-disabled, not disabled: a disabled button drops keyboard
                // focus, which happens to the button just pressed on the last page.
                aria-disabled={page <= 1}
                onClick={() => {
                  if (page > 1) goTo(Math.min(page - 1, lastPage));
                }}
                className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container aria-disabled:opacity-50 aria-disabled:cursor-default"
              >
                ← Newer
              </button>
              <span aria-live="polite" className="text-sm text-on-surface-variant tabular-nums">
                Page {page} of {lastPage}
              </span>
              <button
                type="button"
                aria-disabled={page >= lastPage}
                onClick={() => {
                  if (page < lastPage) goTo(page + 1);
                }}
                className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container aria-disabled:opacity-50 aria-disabled:cursor-default"
              >
                Older →
              </button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}

function Summary({ statement }: { statement: SellerStatement }) {
  const { summary, nextReleaseAt } = statement;
  const rest: { label: string; amount: number; hint?: string }[] = [
    { label: 'Awaiting delivery', amount: summary.awaitingDeliveryPaise },
    {
      label: 'Held after delivery',
      amount: summary.heldPaise,
      hint: nextReleaseAt === null ? undefined : `Next release ${formatDay(nextReleaseAt)}`,
    },
    { label: 'Paid to your bank', amount: summary.paidOutPaise },
  ];

  return (
    <section aria-label="Your balance">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
              Owed to you now
            </p>
            <p
              data-testid="owed-now"
              className="text-4xl font-extrabold text-emerald-800 tabular-nums"
            >
              {formatINR(summary.owedNowPaise)}
            </p>
            {summary.adjustmentPaise !== 0 && (
              <p className="text-xs text-on-surface-variant">
                Includes corrections of {signed(summary.adjustmentPaise)}
              </p>
            )}
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            {rest.map((item) => (
              <div key={item.label}>
                <dt className="text-xs text-on-surface-variant">{item.label}</dt>
                <dd className="font-bold tabular-nums text-on-surface">{formatINR(item.amount)}</dd>
                {item.hint !== undefined && (
                  <dd className="text-xs text-on-surface-variant">{item.hint}</dd>
                )}
              </div>
            ))}
          </dl>
        </div>
      </Card>
    </section>
  );
}

function Entries({ items }: { items: SellerStatementEntry[] }) {
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Money in and out of your account, newest first</caption>
          <thead>
            <tr className="text-left text-xs text-on-surface-variant">
              <th scope="col" className="hidden pb-2 font-bold sm:table-cell">
                Date
              </th>
              <th scope="col" className="pb-2 font-bold">
                What
              </th>
              <th scope="col" className="pb-2 font-bold text-right">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-outline-variant/50 align-top">
                <td className="hidden py-2 pr-3 whitespace-nowrap text-on-surface-variant sm:table-cell">
                  {formatDay(item.createdAt)}
                </td>
                <td className="py-2 pr-3">
                  <span className="font-bold text-on-surface">{entryLabel(item.entryType)}</span>
                  {item.orderCode !== null && (
                    <span className="ml-2 whitespace-nowrap font-mono text-xs text-on-surface-variant">
                      {item.orderCode}
                    </span>
                  )}
                  <span className="block text-xs text-on-surface-variant sm:hidden">
                    {formatDay(item.createdAt)}
                  </span>
                  {item.entryType !== 'sale' && (
                    <span className="block text-xs text-on-surface-variant">{item.note}</span>
                  )}
                  {item.commissionPaise !== null && item.commissionPaise > 0 && (
                    <span className="block text-xs text-on-surface-variant">
                      Buyer paid {formatINR(item.grossPaise ?? 0)}, our commission{' '}
                      {formatINR(item.commissionPaise)}
                    </span>
                  )}
                </td>
                <td
                  className={`py-2 text-right font-bold tabular-nums whitespace-nowrap ${
                    item.amountPaise < 0 ? 'text-on-surface' : 'text-emerald-800'
                  }`}
                >
                  {signed(item.amountPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function EarningsSkeleton() {
  return (
    <div role="status" aria-label="Loading your earnings" className="space-y-4">
      <Card>
        <div className="space-y-3">
          <Skeleton width="25%" />
          <Skeleton width="40%" height="2.5rem" />
        </div>
      </Card>
      <Card>
        <Skeleton variant="rectangular" height="10rem" />
      </Card>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default SellerEarningsPage;
