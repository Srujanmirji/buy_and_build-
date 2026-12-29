import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'react-router';
import type { AdminDelivery, AdminDeliveryPage } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { ApiError } from '../../../shared/api/problem';
import { getSession } from '../../../shared/stores/session.store';
import { fetchAdminDeliveries, markCollected, markDelivered } from '../admin.api';

/**
 * Paid orders nobody has delivered yet, so the office can see what is stuck
 * and move it: collect from the seller, then hand over against the code the
 * customer reads out. A second view lists orders refunded while a driver had
 * them, whose goods go back to the seller.
 *
 * Only the admin who collected an order can deliver it: the server refuses
 * anyone else, so the button is shown to nobody else.
 */
const PAGE_SIZE = 25;
/** The API's furthest page start. */
const MAX_OFFSET = 10_000;
const CODE = /^\d{6}$/;

type View = 'open' | 'returns';
type Notice = { tone: 'success' | 'error'; text: string };

const STATUS_LABEL: Record<string, { label: string; style: string }> = {
  confirmed: { label: 'Waiting to be collected', style: 'bg-amber-100 text-amber-900' },
  dispatched: { label: 'Out for delivery', style: 'bg-sky-100 text-sky-900' },
  cancelled: { label: 'Refunded while out', style: 'bg-rose-100 text-rose-900' },
};

export function DeliveriesView() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'returns' ? 'returns' : 'open';
  const rawOffset = Number(params.get('offset') ?? 0);
  const offset = Number.isInteger(rawOffset) && rawOffset > 0 ? Math.min(rawOffset, MAX_OFFSET) : 0;
  const me = getSession()?.user.id ?? null;

  const [page, setPage] = useState<AdminDeliveryPage | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  // A refusal per order. Kept here, not in the row, so a refresh that moves
  // the order off this list still leaves its message on screen.
  const [refusals, setRefusals] = useState<Record<string, string>>({});
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const shouldFocusNotice = useRef(false);

  // Which page is on screen, read by actions that finish after it changed.
  const where = `${view}:${offset}`;
  const whereRef = useRef(where);
  whereRef.current = where;
  // Only the newest load may write: an older reply, or one for a page left
  // since, must not replace what is on screen.
  const latestLoad = useRef(0);

  useEffect(() => {
    setNotice(null);
    setRefusals({});
  }, [view, offset]);

  const load = useCallback(
    (isQuiet: boolean) => {
      const id = ++latestLoad.current;
      if (!isQuiet) setPage(null);
      fetchAdminDeliveries({ view, offset })
        .then((found) => {
          if (id !== latestLoad.current) return;
          setPage(found);
          setError('');
        })
        .catch((cause: unknown) => {
          if (id !== latestLoad.current) return;
          setError(cause instanceof Error ? cause.message : 'Could not load deliveries.');
        });
    },
    [view, offset],
  );

  useEffect(() => {
    setError('');
    load(false);
  }, [load, attempt]);

  useLayoutEffect(() => {
    if (notice && shouldFocusNotice.current) {
      shouldFocusNotice.current = false;
      noticeRef.current?.focus();
    }
  }, [notice]);

  const setParam = (changes: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [name, value] of Object.entries(changes)) {
        if (value === null) next.delete(name);
        else next.set(name, value);
      }
      return next;
    });

  const done = (text: string) => {
    // Finished after the admin moved to another view or page: that page is already fresh.
    if (whereRef.current !== where) return;
    shouldFocusNotice.current = true;
    setNotice({ tone: 'success', text });
    load(true);
  };

  const refused = (order: AdminDelivery, cause: unknown, fallback: string) => {
    if (whereRef.current !== where) return;
    const message = cause instanceof Error ? cause.message : fallback;
    setRefusals((now) => ({ ...now, [order.orderCode]: message }));
    // 409: the order changed under us (taken, already out, refunded). Show it as it is now.
    if (cause instanceof ApiError && cause.status === 409) load(true);
  };

  const shownCodes = new Set(page?.items.map((order) => order.orderCode));
  const gone = Object.entries(refusals).filter(([code]) => page !== null && !shownCodes.has(code));

  return (
    <div className="space-y-6" data-testid="deliveries">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Deliveries
        </h2>
        <p className="text-sm text-slate-600 font-medium mt-1">
          Paid orders not yet delivered, oldest payment first. Nothing here shows the
          customer&rsquo;s name, number, address or delivery code.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Which orders">
        <Button
          variant={view === 'open' ? 'primary' : 'outline'}
          aria-pressed={view === 'open'}
          onClick={() => setParam({ view: null, offset: null })}
        >
          Waiting for delivery
        </Button>
        <Button
          variant={view === 'returns' ? 'primary' : 'outline'}
          aria-pressed={view === 'returns'}
          onClick={() => setParam({ view: 'returns', offset: null })}
        >
          Refunded while out: return to seller
        </Button>
      </div>

      {notice && (
        <p
          ref={noticeRef}
          tabIndex={-1}
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold"
        >
          {notice.text}
        </p>
      )}
      {gone.map(([code, message]) => (
        <p
          key={code}
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {code}: {message}
        </p>
      ))}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold flex flex-wrap items-center justify-between gap-3"
        >
          {error}
          <Button variant="outline" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      )}

      {page === null && !error && <LoadingRows />}

      {page?.items.length === 0 && (
        <div className="py-16 text-center">
          {offset > 0 ? (
            <>
              <p className="text-sm font-bold text-slate-800">Nothing on this page.</p>
              <Button variant="outline" className="mt-3" onClick={() => setParam({ offset: null })}>
                Back to the first page
              </Button>
            </>
          ) : (
            <p className="text-sm font-bold text-slate-800">
              {view === 'open'
                ? 'No paid order is waiting for delivery.'
                : 'No order was refunded while out for delivery.'}
            </p>
          )}
        </div>
      )}

      {page && page.items.length > 0 && (
        <>
          <ul className="space-y-3">
            {page.items.map((order) => (
              <DeliveryRow
                key={order.orderCode}
                order={order}
                me={me}
                canAct={view === 'open'}
                refusal={refusals[order.orderCode] ?? ''}
                onAttempt={() => {
                  setNotice(null);
                  setRefusals(({ [order.orderCode]: _cleared, ...rest }) => rest);
                }}
                onDone={done}
                onRefused={refused}
              />
            ))}
          </ul>

          {(offset > 0 || page.hasMore) && (
            <nav aria-label="Pages" className="flex items-center justify-between gap-3">
              {offset > 0 ? (
                <Button
                  variant="outline"
                  onClick={() =>
                    setParam({ offset: offset > PAGE_SIZE ? String(offset - PAGE_SIZE) : null })
                  }
                >
                  Previous page
                </Button>
              ) : (
                <span />
              )}
              {page.hasMore && offset + PAGE_SIZE <= MAX_OFFSET && (
                <Button
                  variant="outline"
                  onClick={() => setParam({ offset: String(offset + PAGE_SIZE) })}
                >
                  Next page
                </Button>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function LoadingRows() {
  return (
    <div role="status">
      <span className="sr-only">Loading deliveries…</span>
      <ul className="space-y-3" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <li
            key={index}
            className="h-28 rounded-2xl bg-slate-100 animate-pulse motion-reduce:animate-none"
          />
        ))}
      </ul>
    </div>
  );
}

function DeliveryRow({
  order,
  me,
  canAct,
  refusal,
  onAttempt,
  onDone,
  onRefused,
}: {
  order: AdminDelivery;
  me: string | null;
  canAct: boolean;
  refusal: string;
  onAttempt: () => void;
  onDone: (text: string) => void;
  onRefused: (order: AdminDelivery, cause: unknown, fallback: string) => void;
}) {
  const formId = useId();
  const codeId = useId();
  const hintId = useId();
  const refusalId = useId();
  const refusalRef = useRef<HTMLParagraphElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const shown = STATUS_LABEL[order.status] ?? {
    label: order.status,
    style: 'bg-slate-200 text-slate-700',
  };
  const collector = order.collectedBy;
  const isMine = collector !== null && collector.id === me;

  // A refresh can remove the button that was pressed; keep the reader on this row.
  useEffect(() => {
    if (refusal && document.activeElement === document.body) refusalRef.current?.focus();
  }, [refusal]);

  const collect = async () => {
    setIsBusy(true);
    onAttempt();
    try {
      await markCollected(order.orderCode);
      onDone(`${order.orderCode} marked collected by you.`);
    } catch (cause) {
      onRefused(order, cause, 'Could not mark this order collected.');
    } finally {
      setIsBusy(false);
    }
  };

  const deliver = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsBusy(true);
    onAttempt();
    try {
      await markDelivered(order.orderCode, code);
      onDone(`${order.orderCode} delivered.`);
    } catch (cause) {
      onRefused(order, cause, 'Could not mark this order delivered.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <li className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-600">{order.orderCode}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${shown.style}`}>
              {shown.label}
            </span>
          </div>
          <p className="font-bold text-slate-900">
            {order.sellerName ?? 'Our own stock'} · {formatINR(order.totalPaise)}
          </p>
          <p className="text-sm text-slate-600">
            To {order.deliveryPincode} · {order.deliverySlot}
            {order.paidAt && <> · paid {new Date(order.paidAt).toLocaleDateString('en-IN')}</>}
          </p>
          {collector && (
            <p className="text-sm text-slate-700">
              {isMine && canAct
                ? 'Collected by you'
                : `Collected by ${collector.name ?? 'an unnamed account'} (${collector.role})`}
              {order.dispatchedAt && <> · {new Date(order.dispatchedAt).toLocaleString('en-IN')}</>}
            </p>
          )}
        </div>

        {canAct && collector === null && (
          <div className="shrink-0">
            <Button variant="outline" isLoading={isBusy} onClick={() => void collect()}>
              Mark collected
            </Button>
          </div>
        )}
        {canAct && isMine && (
          <div className="shrink-0">
            <Button
              variant="outline"
              aria-expanded={isOpen}
              aria-controls={formId}
              disabled={isBusy}
              onClick={() => setIsOpen((open) => !open)}
            >
              Delivered: enter the customer&rsquo;s code
            </Button>
          </div>
        )}
      </div>

      {isOpen && (
        <form
          id={formId}
          onSubmit={(event) => void deliver(event)}
          className="space-y-3 border-t border-slate-100 pt-4"
        >
          <label htmlFor={codeId} className="block text-sm font-bold text-slate-800">
            Customer&rsquo;s 6-digit code
          </label>
          <input
            id={codeId}
            value={code}
            onChange={(event) => setCode(event.target.value.trim())}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            aria-describedby={refusal ? `${hintId} ${refusalId}` : hintId}
            className="w-40 min-h-[44px] rounded-xl border border-slate-300 px-3 font-mono text-lg tracking-widest"
          />
          <p id={hintId} className="text-xs text-slate-600">
            The customer reads it off their order. Five wrong codes lock the order for an hour.
          </p>
          {!CODE.test(code) && (
            <p id={`${codeId}-why`} className="text-xs font-medium text-on-surface-variant">
              Enter all 6 digits to confirm.
            </p>
          )}
          <Button
            type="submit"
            isLoading={isBusy}
            disabled={!CODE.test(code)}
            aria-describedby={CODE.test(code) ? undefined : `${codeId}-why`}
            className="font-black"
          >
            Confirm delivered
          </Button>
        </form>
      )}

      {refusal && (
        <p
          id={refusalId}
          ref={refusalRef}
          tabIndex={-1}
          role="alert"
          className="text-sm font-bold text-rose-800"
        >
          {refusal}
        </p>
      )}
    </li>
  );
}
