import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { SellerEnquiry, SellerEnquiryPage } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { bySend } from '@buybuild/utils/enquiry-sends';
import { formatPhone } from '@buybuild/utils/formatters';
import { useSession } from '../../../shared/stores/session.store';
import { fetchSellerEnquiries, setSellerEnquiryStatus, type SellerEnquiryStatus } from '../seller.api';

export const meta: MetaFunction = () => [{ title: 'Your enquiries — Buy N Build' }];

const PAGE_SIZE = 20;

const STATUS_LABEL: Record<SellerEnquiryStatus, string> = {
  new: 'New',
  called: 'Called',
  closed: 'Closed',
};

const STATUS_STYLE: Record<SellerEnquiryStatus, string> = {
  new: 'bg-amber-100 text-amber-900',
  called: 'bg-sky-100 text-sky-800',
  closed: 'bg-slate-200 text-slate-700',
};

const TABS: SellerEnquiryStatus[] = ['new', 'called', 'closed'];

function isStatus(value: string | null): value is SellerEnquiryStatus {
  return value !== null && TABS.some((status) => status === value);
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/**
 * The enquiries buyers sent this seller, newest first.
 *
 * Unlike orders, each one carries the buyer's name and number: they asked to
 * be called back with a price. The seller marks them called or closed to keep
 * track. Status and page live in the URL.
 */
export function SellerEnquiriesPage() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get('status');
  const status = isStatus(rawStatus) ? rawStatus : undefined;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  const [result, setResult] = useState<SellerEnquiryPage | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  /** Numbers each read of the waiting count, so a late answer cannot replace a newer one. */
  const countRead = useRef(0);

  useEffect(() => {
    if (!session) {
      setIsLoading(false);
      return;
    }

    let isCurrent = true;
    countRead.current += 1;
    setIsLoading(true);
    fetchSellerEnquiries({ status, page, limit: PAGE_SIZE })
      .then((found) => {
        if (!isCurrent) return;
        setResult(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (isCurrent) setError(cause instanceof Error ? cause.message : 'Could not load your enquiries.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [session, status, page, attempt]);

  const go = (next: { status?: SellerEnquiryStatus | null; page?: number }) =>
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

  /**
   * Marking one row marks every product of that send, so all of them change
   * here. The waiting count is the server's: it counts sends, over every page.
   */
  const mark = (ids: ReadonlySet<string>, next: SellerEnquiryStatus) => {
    setResult((current) =>
      current === null
        ? current
        : {
            ...current,
            items: current.items.map((item) => (ids.has(item.id) ? { ...item, status: next } : item)),
          },
    );
    const read = ++countRead.current;
    fetchSellerEnquiries({ status, page, limit: PAGE_SIZE })
      .then(({ newCount }) => {
        if (read === countRead.current) setResult((current) => current && { ...current, newCount });
      })
      // The mark was saved; only the count is old, until the next load.
      .catch(() => undefined);
  };

  if (!session) {
    return <p className="p-8 text-sm text-on-surface-variant">Sign in to see your enquiries.</p>;
  }

  const lastPage = result === null ? 1 : Math.max(1, Math.ceil(result.total / result.limit));

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-on-surface">Your enquiries</h1>
          <p className="text-sm text-on-surface-variant">
            Buyers near you asked about your products. Call them back with your price.
            {result !== null && result.newCount > 0 && (
              <strong className="ml-1 text-on-surface">{result.newCount} waiting for a call.</strong>
            )}
          </p>
        </div>
        <Link to="/seller/materials" className="text-sm font-bold text-primary underline">
          Prices and delivery areas →
        </Link>
      </header>

      <div role="group" aria-label="Enquiry status" className="flex flex-wrap gap-2">
        {[null, ...TABS].map((value) => {
          const isSelected = (value ?? undefined) === status;
          return (
            <button
              key={value ?? 'all'}
              type="button"
              aria-pressed={isSelected}
              onClick={() => go({ status: value })}
              className={`min-h-[44px] rounded-full border px-4 text-sm font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${
                isSelected
                  ? 'border-on-surface bg-on-surface text-white'
                  : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              {value === null ? 'All' : STATUS_LABEL[value]}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div role="status" aria-label="Loading enquiries" className="space-y-4">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} variant="rectangular" className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : error !== '' ? (
        <Card>
          <div className="flex flex-col items-center gap-3 py-6">
            <p role="alert" data-testid="seller-enquiries-error" className="text-sm font-bold text-error text-center">
              {error}
            </p>
            <button
              type="button"
              onClick={() => setAttempt((current) => current + 1)}
              className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer"
            >
              Try again
            </button>
          </div>
        </Card>
      ) : result === null || result.items.length === 0 ? (
        <EmptyState
          title={status === undefined ? 'No enquiries yet' : `Nothing marked ${STATUS_LABEL[status].toLowerCase()}`}
          description={
            status === undefined
              ? 'When a buyer near you enquires about something you sell, it appears here and you get a notification.'
              : 'Enquiries move here as you mark them.'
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
          <ul className="space-y-4" data-testid="seller-enquiries">
            {bySend(result.items).map((rows) => (
              <li key={rows[0].id}>
                <EnquiryCard rows={rows} onMarked={mark} />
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

/** "50 bag", or nothing when the buyer did not say. */
function amount({ quantity, unit }: SellerEnquiry): string {
  return quantity === null ? '' : ` · ${quantity} ${unit ?? ''}`;
}

/** One buyer's send: a row for each product they asked this seller about. */
function EnquiryCard({
  rows,
  onMarked,
}: {
  rows: [SellerEnquiry, ...SellerEnquiry[]];
  onMarked: (ids: ReadonlySet<string>, next: SellerEnquiryStatus) => void;
}) {
  const [enquiry] = rows;
  const isOne = rows.length === 1;
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const mark = async (next: SellerEnquiryStatus) => {
    setIsSaving(true);
    setError('');
    try {
      const updated = await setSellerEnquiryStatus(enquiry.id, next);
      onMarked(new Set(rows.map((row) => row.id)), updated.status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update this enquiry.');
    } finally {
      setIsSaving(false);
    }
  };

  const actions: { status: SellerEnquiryStatus; label: string }[] =
    enquiry.status === 'new'
      ? [
          { status: 'called', label: 'Mark called' },
          { status: 'closed', label: 'Close' },
        ]
      : enquiry.status === 'called'
        ? [{ status: 'closed', label: 'Close' }]
        : [{ status: 'new', label: 'Reopen' }];

  return (
    <Card>
      <article className="space-y-3" aria-label={`Enquiry from ${enquiry.buyerName ?? 'a buyer'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-extrabold text-on-surface">
              {isOne ? (enquiry.productName ?? 'General enquiry') : `${rows.length} products`}
            </p>
            <p className="text-xs text-on-surface-variant">
              {formatWhen(enquiry.createdAt)} · For {enquiry.pincode}
              {isOne && amount(enquiry)}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[enquiry.status]}`}>
            {STATUS_LABEL[enquiry.status]}
          </span>
        </div>

        {!isOne && (
          <ul className="space-y-1 text-sm font-bold text-on-surface">
            {rows.map((row) => (
              <li key={row.id}>
                {row.productName ?? 'General enquiry'}
                <span className="font-normal text-on-surface-variant">{amount(row)}</span>
              </li>
            ))}
          </ul>
        )}

        {enquiry.message && (
          <p className="rounded-xl bg-surface-container-low p-3 text-sm text-on-surface whitespace-pre-line">
            {enquiry.message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-3">
          <div>
            <p className="text-sm font-bold text-on-surface">{enquiry.buyerName ?? 'Buyer'}</p>
            <a href={`tel:${enquiry.buyerPhone}`} className="text-sm font-bold text-primary underline">
              {formatPhone(enquiry.buyerPhone)}
            </a>
          </div>
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <button
                key={action.status}
                type="button"
                disabled={isSaving}
                onClick={() => void mark(action.status)}
                className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer hover:bg-surface-container-low disabled:opacity-50"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-bold text-error">
            {error}
          </p>
        )}
      </article>
    </Card>
  );
}

// Route module: the framework renders the default export for this path.
export default SellerEnquiriesPage;
