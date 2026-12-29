import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { PayoutBatch, PayoutDue, SellerBalance } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { fetchPayoutsDue, recordPayout } from '../admin.api';
import { ApiError } from '../../../shared/api/problem';

type Page = { items: PayoutDue[]; total: number; page: number; owedBackPaise: number | null };

/**
 * Orders past their hold, and the form that records a bank transfer against
 * them.
 *
 * The seller lives in the URL, so the list can be shared and reloaded. Only
 * with one seller chosen can orders be ticked: a transfer goes to one seller,
 * and only then does the server say what that seller owes back.
 */
export function PayoutsDue({
  sellers,
  onRecorded,
}: {
  sellers: SellerBalance[];
  onRecorded: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const sellerId = params.get('seller') ?? '';
  const [due, setDue] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // Bumped after a payout is recorded, to read the list again.
  const [version, setVersion] = useState(0);
  const [lastRecorded, setLastRecorded] = useState<PayoutBatch | null>(null);
  const sellerSelectId = useId();
  const statusRef = useRef<HTMLParagraphElement>(null);
  // Which list the screen is showing. A page that comes back for another
  // seller, or from before a payout was recorded, is dropped.
  const listKey = useRef('');
  const sellerName = sellers.find((seller) => seller.sellerId === sellerId)?.sellerName ?? '';

  useEffect(() => {
    let isCurrent = true;
    listKey.current = `${sellerId}:${version}`;
    setError('');
    fetchPayoutsDue({ sellerId: sellerId || undefined, page: 1 })
      .then((page) => isCurrent && setDue(page))
      .catch((cause: unknown) => {
        if (isCurrent)
          setError(cause instanceof Error ? cause.message : 'Could not load what is due.');
      });
    return () => {
      isCurrent = false;
    };
  }, [sellerId, version]);

  useEffect(() => {
    if (lastRecorded !== null) statusRef.current?.focus();
  }, [lastRecorded]);

  const loadMore = () => {
    if (!due) return;
    const key = listKey.current;
    setIsLoadingMore(true);
    fetchPayoutsDue({ sellerId: sellerId || undefined, page: due.page + 1 })
      .then((next) => {
        if (listKey.current !== key) return;
        setDue((current) =>
          current !== null && current.page + 1 === next.page
            ? {
                ...next,
                // Paging by offset can repeat a row if the list moved in between.
                items: [
                  ...current.items,
                  ...next.items.filter(
                    (row) => !current.items.some((seen) => seen.orderCode === row.orderCode),
                  ),
                ],
              }
            : current,
        );
      })
      .catch((cause: unknown) => {
        if (listKey.current === key) {
          setError(cause instanceof Error ? cause.message : 'Could not load more.');
        }
      })
      .finally(() => setIsLoadingMore(false));
  };

  const chooseSeller = (next: string) => {
    setDue(null);
    setLastRecorded(null);
    setParams((current) => {
      const updated = new URLSearchParams(current);
      if (next) updated.set('seller', next);
      else updated.delete('seller');
      return updated;
    });
  };

  return (
    <section aria-labelledby={`${sellerSelectId}-heading`} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id={`${sellerSelectId}-heading`} className="text-sm font-bold text-on-surface">
          Orders past their hold
        </h3>
        <div>
          <label
            htmlFor={sellerSelectId}
            className="block text-xs font-bold text-on-surface-variant"
          >
            Seller
          </label>
          <select
            id={sellerSelectId}
            value={sellerId}
            onChange={(event) => chooseSeller(event.target.value)}
            className="mt-1 block min-h-11 rounded-xl border border-outline-variant bg-surface px-3 text-sm text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
          >
            <option value="">All sellers</option>
            {sellers.map((seller) => (
              <option key={seller.sellerId} value={seller.sellerId}>
                {seller.sellerName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}
      {/* Always in the page, so screen readers announce the text when it arrives. */}
      <p
        ref={statusRef}
        role="status"
        tabIndex={-1}
        className="text-sm font-bold text-emerald-800 empty:hidden focus:outline-none"
      >
        {lastRecorded === null
          ? ''
          : `Recorded ${formatINR(lastRecorded.amountPaise)} paid to ${sellerName || 'the seller'} for ${lastRecorded.paidOrderCodes.join(', ')}.`}
      </p>

      {due === null ? (
        error === '' && <p className="text-sm text-on-surface-variant">Loading orders…</p>
      ) : sellerId === '' ? (
        <>
          <p className="text-sm text-on-surface-variant">
            Choose a seller to record a bank transfer to them.
          </p>
          <DueTable due={due.items} />
          <LoadMore due={due} isLoading={isLoadingMore} onClick={loadMore} />
        </>
      ) : (
        <RecordPayoutForm
          // A new form, and so a new payout id, for each seller and each payout.
          key={`${sellerId}:${version}`}
          sellerId={sellerId}
          sellerName={sellerName}
          due={due}
          isLoadingMore={isLoadingMore}
          onLoadMore={loadMore}
          onRecorded={(batch) => {
            // The old rows include what was just paid; show none until the list is read again.
            setDue(null);
            setLastRecorded(batch);
            setVersion((current) => current + 1);
            onRecorded();
          }}
        />
      )}
    </section>
  );
}

function RecordPayoutForm({
  sellerId,
  sellerName,
  due,
  isLoadingMore,
  onLoadMore,
  onRecorded,
}: {
  sellerId: string;
  sellerName: string;
  due: Page;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onRecorded: (batch: PayoutBatch) => void;
}) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  // What the admin typed, if they changed the amount; otherwise it follows the ticks.
  const [typedRupees, setTypedRupees] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [failure, setFailure] = useState('');
  const [failures, setFailures] = useState(0);
  // Set when no answer came back: the payout may be recorded already, so the
  // retry must be exactly the same request for the server to recognise it.
  const [isLocked, setIsLocked] = useState(false);
  const failureRef = useRef<HTMLParagraphElement>(null);
  // Made once per form, so a retry after a lost answer is recognised as the same payout.
  const [payoutId] = useState(() => crypto.randomUUID());
  const amountId = useId();
  const referenceId = useId();
  const problemId = useId();

  const owedBackPaise = due.owedBackPaise ?? 0;
  const tickedPaise = due.items
    .filter((row) => ticked.has(row.orderCode))
    .reduce((sum, row) => sum + row.amountPaise, 0);
  const computedPaise = tickedPaise - owedBackPaise;
  const rupees = typedRupees ?? (computedPaise > 0 ? (computedPaise / 100).toFixed(2) : '');
  const amountPaise = Math.round(Number(rupees) * 100);

  const problem =
    ticked.size === 0
      ? 'Tick the orders this transfer paid for.'
      : computedPaise <= 0
        ? `This seller owes back ${formatINR(owedBackPaise)}, as much as these orders. Tick more orders.`
        : !Number.isFinite(amountPaise) || amountPaise <= 0
          ? 'Enter the amount sent.'
          : reference.trim().length < 4
            ? 'Enter the bank reference (UTR) of the transfer.'
            : '';

  useEffect(() => {
    if (failures > 0) failureRef.current?.focus();
  }, [failures]);

  const toggle = (orderCode: string) => {
    setTypedRupees(null);
    setTicked((current) => {
      const next = new Set(current);
      if (next.has(orderCode)) next.delete(orderCode);
      else next.add(orderCode);
      return next;
    });
  };

  const send = async () => {
    setIsSending(true);
    setFailure('');
    try {
      const batch = await recordPayout({
        payoutId,
        sellerId,
        orderCodes: due.items
          .filter((row) => ticked.has(row.orderCode))
          .map((row) => row.orderCode),
        reference: reference.trim(),
        amountPaise,
      });
      onRecorded(batch);
    } catch (cause) {
      // The server answered: nothing was written, so the form may be changed.
      const isAnswered = cause instanceof ApiError;
      setIsLocked(!isAnswered);
      setFailure(
        isAnswered
          ? cause.message
          : 'No answer came back, so this payout may already be recorded. Send it again unchanged to find out.',
      );
      setFailures((count) => count + 1);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-3">
      {owedBackPaise > 0 && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">
          {sellerName || 'This seller'} owes {formatINR(owedBackPaise)} back from refunds. It comes
          off this payout.
        </p>
      )}

      <DueTable
        due={due.items}
        ticked={ticked}
        onToggle={toggle}
        isDisabled={isSending || isLocked}
      />
      <LoadMore due={due} isLoading={isLoadingMore} onClick={onLoadMore} />

      {due.items.length > 0 && (
        <form
          aria-label={`Record a payout to ${sellerName || 'this seller'}`}
          className="space-y-3 rounded-2xl border border-outline-variant p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!problem) void send();
          }}
        >
          <p className="text-sm font-bold text-on-surface">Record a bank transfer</p>
          <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
            <div>
              <label htmlFor={amountId} className="block text-xs font-bold text-on-surface-variant">
                Amount sent (₹)
              </label>
              <input
                id={amountId}
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={rupees}
                disabled={isSending || isLocked}
                onChange={(event) => setTypedRupees(event.target.value)}
                aria-describedby={problem ? problemId : undefined}
                className="mt-1 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-sm font-semibold tabular-nums text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
              />
            </div>
            <div>
              <label
                htmlFor={referenceId}
                className="block text-xs font-bold text-on-surface-variant"
              >
                Bank reference (UTR)
              </label>
              <input
                id={referenceId}
                type="text"
                maxLength={64}
                autoComplete="off"
                value={reference}
                disabled={isSending || isLocked}
                onChange={(event) => setReference(event.target.value)}
                aria-describedby={problem ? problemId : undefined}
                className="mt-1 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 font-mono text-sm text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
              />
            </div>
          </div>

          {problem && (
            <p id={problemId} className="text-xs font-semibold text-on-surface-variant">
              {problem}
            </p>
          )}
          {failure !== '' && (
            <p
              ref={failureRef}
              role="alert"
              tabIndex={-1}
              className="text-sm font-bold text-rose-700 focus:outline-none"
            >
              {failure}
            </p>
          )}

          <Button type="submit" size="sm" disabled={Boolean(problem)}
            aria-describedby={problem ? problemId : undefined}
            isLoading={isSending}
          >
            {amountPaise > 0 ? `Record ${formatINR(amountPaise)} paid` : 'Record payout'}
          </Button>
        </form>
      )}
    </div>
  );
}

function LoadMore({
  due,
  isLoading,
  onClick,
}: {
  due: Page;
  isLoading: boolean;
  onClick: () => void;
}) {
  if (due.items.length >= due.total) return null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" size="sm" variant="ghost" isLoading={isLoading} onClick={onClick}>
        Load more
      </Button>
      <p className="text-xs text-on-surface-variant">
        Showing {due.items.length} of {due.total}
      </p>
    </div>
  );
}

function DueTable({
  due,
  ticked,
  onToggle,
  isDisabled = false,
}: {
  due: PayoutDue[];
  ticked?: ReadonlySet<string>;
  onToggle?: (orderCode: string) => void;
  isDisabled?: boolean;
}) {
  if (due.length === 0) {
    return <p className="text-sm text-on-surface-variant">Nothing is waiting to be paid out.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant">
      <table className="w-full text-sm">
        <caption className="p-3 text-left text-xs font-bold uppercase tracking-wide text-on-surface-variant">
          Orders past their hold — settle these
        </caption>
        <thead className="bg-surface-variant text-xs uppercase text-on-surface-variant">
          <tr>
            {onToggle && (
              <th className="p-3 text-left">
                <span className="sr-only">Pay</span>
              </th>
            )}
            <th className="p-3 text-left">Order</th>
            <th className="p-3 text-left">Seller</th>
            <th className="p-3 text-right">Customer paid</th>
            <th className="p-3 text-right">Refunded</th>
            <th className="p-3 text-right">We kept</th>
            <th className="p-3 text-right">Owed</th>
            <th className="p-3 text-left">Released</th>
          </tr>
        </thead>
        <tbody>
          {due.map((row) => (
            <tr key={row.orderCode} className="border-t border-outline-variant">
              {onToggle && (
                <td className="p-1">
                  <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      checked={ticked?.has(row.orderCode) ?? false}
                      disabled={isDisabled}
                      onChange={() => onToggle(row.orderCode)}
                      className="size-5 accent-on-surface focus-visible:ring-2 focus-visible:ring-sky-600"
                    />
                    <span className="sr-only">Pay {row.orderCode}</span>
                  </label>
                </td>
              )}
              <td className="whitespace-nowrap p-3 font-mono text-xs">{row.orderCode}</td>
              <td className="p-3">{row.sellerName}</td>
              <td className="p-3 text-right tabular-nums">{formatINR(row.grossPaise)}</td>
              <td className="p-3 text-right tabular-nums text-on-surface-variant">
                {row.refundedPaise > 0 ? formatINR(row.refundedPaise) : '—'}
              </td>
              <td className="p-3 text-right tabular-nums text-on-surface-variant">
                {formatINR(row.commissionPaise)}
              </td>
              <td className="p-3 text-right font-black tabular-nums">
                {formatINR(row.amountPaise)}
              </td>
              <td className="p-3 text-xs text-on-surface-variant">
                {row.releaseAt === null || row.releaseAt === undefined
                  ? '—'
                  : new Date(row.releaseAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
