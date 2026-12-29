import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { UnappliedPayment } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import {
  fetchUnappliedPayments,
  refundUnappliedPayment,
  resolveUnappliedPayment,
} from '../admin.api';

/**
 * Payments to refund: money Cashfree took that no order could take.
 *
 * Each was held once, and its buyer told it will be refunded. Refund sends
 * the whole amount back through the Cashfree order it was paid on, after a
 * confirmation, since it moves money. Resolve closes one handled some other
 * way, such as in the Cashfree dashboard, with a note saying how.
 */
const REASON: Record<UnappliedPayment['reason'], string> = {
  order_cancelled: 'Paid after the order was cancelled',
  earlier_attempt: 'Paid on an earlier payment attempt',
  amount_mismatch: 'Paid a different amount from the order total',
  second_payment: 'A second payment on an order already paid',
};

type Notice = { tone: 'success'; text: string };
/** A refused action, kept by the page so it outlives a row that left the list. */
type Refusal = { label: string; text: string };

export function UnappliedPaymentsView({ onDecided }: { onDecided?: () => void }) {
  const [items, setItems] = useState<UnappliedPayment[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [refusals, setRefusals] = useState<Record<string, Refusal>>({});
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const shouldFocusNotice = useRef(false);
  // Only the newest load may write: an older reply must not replace what is on screen.
  const latestLoad = useRef(0);

  const load = useCallback((isQuiet: boolean) => {
    const id = ++latestLoad.current;
    if (!isQuiet) setItems(null);
    fetchUnappliedPayments()
      .then((found) => {
        if (id !== latestLoad.current) return;
        setItems(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (id !== latestLoad.current) return;
        setError(cause instanceof Error ? cause.message : 'Could not load payments to refund.');
      });
  }, []);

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

  const done = (text: string) => {
    shouldFocusNotice.current = true;
    setNotice({ tone: 'success', text });
    onDecided?.();
    load(true);
  };

  // Another admin may have refunded or resolved it already: the reload then
  // drops the row, and its refusal is shown here instead of with it.
  const shownIds = new Set(items?.map((payment) => payment.id));
  const gone = Object.entries(refusals).filter(([id]) => items !== null && !shownIds.has(id));

  return (
    <div className="space-y-6" data-testid="unapplied-payments">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
            Payments to refund
          </h2>
          {/* Cashfree settles refunds in its own time; this shows where they stand now. */}
          <Button variant="outline" onClick={() => load(false)}>
            Refresh
          </Button>
        </div>
        <p className="text-sm text-slate-600 font-medium mt-1">
          Money Cashfree took that no order could take, oldest first. Each buyer has been told it
          will be refunded.
        </p>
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

      {gone.map(([id, refusal]) => (
        <p
          key={id}
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {refusal.label}: {refusal.text}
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

      {items === null && !error && <LoadingRows />}

      {items?.length === 0 && (
        <div className="py-16 text-center">
          <p className="text-sm font-bold text-slate-800">No payment is waiting to be refunded.</p>
        </div>
      )}

      {items && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((payment) => (
            <PaymentRow
              key={payment.id}
              payment={payment}
              refusal={refusals[payment.id]?.text ?? ''}
              onAttempt={() => {
                setNotice(null);
                setRefusals(({ [payment.id]: _cleared, ...rest }) => rest);
              }}
              onDone={done}
              onRefused={(label, text) => {
                setRefusals((now) => ({ ...now, [payment.id]: { label, text } }));
                load(true);
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function LoadingRows() {
  return (
    <div role="status">
      <span className="sr-only">Loading payments to refund…</span>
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

function PaymentRow({
  payment,
  refusal,
  onAttempt,
  onDone,
  onRefused,
}: {
  payment: UnappliedPayment;
  refusal: string;
  onAttempt: () => void;
  onDone: (text: string) => void;
  onRefused: (label: string, text: string) => void;
}) {
  const noteId = useId();
  const refusalRef = useRef<HTMLParagraphElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const isReturningFocus = useRef(false);
  const [step, setStep] = useState<'idle' | 'confirm' | 'resolve'>('idle');
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const amount = formatINR(payment.amountPaise);
  const name = payment.orderCode ?? 'a payment with no order';
  const isOpen = payment.status === 'open';

  useEffect(() => {
    if (refusal) refusalRef.current?.focus();
  }, [refusal]);

  // Each step takes focus, so a keyboard or screen reader user lands where the
  // next decision is; Cancel brings it back to the button that opened it.
  useEffect(() => {
    if (step === 'confirm') confirmRef.current?.querySelector('button')?.focus();
    if (step === 'resolve') noteRef.current?.focus();
    if (step === 'idle' && isReturningFocus.current) {
      isReturningFocus.current = false;
      actionsRef.current?.querySelector('button')?.focus();
    }
  }, [step]);

  const cancel = () => {
    isReturningFocus.current = true;
    setStep('idle');
  };

  const act = async (send: () => Promise<UnappliedPayment>) => {
    setIsBusy(true);
    onAttempt();
    try {
      const result = await send();
      setStep('idle');
      if (result.status === 'refunded') onDone(`${amount} refunded on ${name}.`);
      else if (result.status === 'refunding')
        onDone(`Refund of ${amount} on ${name} sent; waiting for Cashfree.`);
      else if (result.status === 'resolved') onDone(`${name} resolved.`);
      else {
        // Cashfree refused it: still open, with its reason on the row.
        onRefused(name, result.refundFailure ?? 'Cashfree refused the refund.');
      }
    } catch (cause) {
      onRefused(name, cause instanceof Error ? cause.message : 'Could not change this payment.');
    } finally {
      setIsBusy(false);
    }
  };

  const resolve = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void act(() => resolveUnappliedPayment(payment.id, note.trim()));
  };

  return (
    <li className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-600">
            {payment.orderCode ?? 'No order'}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              isOpen ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-900'
            }`}
          >
            {isOpen ? 'To refund' : 'Refund sent, waiting for Cashfree'}
          </span>
        </div>
        <p className="font-bold text-slate-900">
          {amount} · {REASON[payment.reason]}
        </p>
        <p className="text-sm text-slate-600">
          Held {new Date(payment.createdAt).toLocaleDateString('en-IN')}
          {payment.refundAttempts > 0 && (
            <>
              {' '}
              · {payment.refundAttempts} refund{' '}
              {payment.refundAttempts === 1 ? 'attempt' : 'attempts'}
            </>
          )}
        </p>
        {payment.refundFailure && !refusal && (
          <p className="text-sm text-rose-800">Last refund refused: {payment.refundFailure}</p>
        )}
      </div>

      {refusal && (
        <p ref={refusalRef} tabIndex={-1} role="alert" className="text-sm font-bold text-rose-800">
          {refusal}
        </p>
      )}

      {isOpen && step === 'idle' && (
        <div ref={actionsRef} className="flex flex-wrap gap-2">
          <Button onClick={() => setStep('confirm')} disabled={isBusy}>
            Refund {amount}
          </Button>
          <Button variant="outline" onClick={() => setStep('resolve')} disabled={isBusy}>
            Resolve another way
          </Button>
        </div>
      )}

      {isOpen && step === 'confirm' && (
        <div
          ref={confirmRef}
          className="space-y-3"
          role="group"
          aria-label={`Confirm refund of ${amount}`}
        >
          <p id={`${noteId}-confirm`} className="text-sm font-bold text-slate-900">
            Refund {amount} to the buyer through Cashfree? This can&rsquo;t be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => void act(() => refundUnappliedPayment(payment.id))}
              disabled={isBusy}
              aria-busy={isBusy}
              aria-describedby={`${noteId}-confirm`}
            >
              {isBusy ? 'Refunding…' : `Yes, refund ${amount}`}
            </Button>
            <Button variant="outline" onClick={cancel} disabled={isBusy}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {isOpen && step === 'resolve' && (
        <form className="space-y-3" onSubmit={resolve}>
          <label htmlFor={noteId} className="block text-sm font-bold text-slate-900">
            What was done instead
          </label>
          <textarea
            ref={noteRef}
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            required
            minLength={3}
            maxLength={300}
            rows={2}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            placeholder="Refunded in the Cashfree dashboard on 14 Dec"
          />
          {note.trim().length < 3 && (
            <p id={`${noteId}-why`} className="text-xs font-medium text-on-surface-variant">
              Write at least 3 characters to resolve.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isBusy || note.trim().length < 3}
              aria-describedby={note.trim().length < 3 ? `${noteId}-why` : undefined}
            >
              Resolve
            </Button>
            <Button variant="outline" type="button" onClick={cancel} disabled={isBusy}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
