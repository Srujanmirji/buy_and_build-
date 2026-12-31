import { useEffect, useState } from 'react';
import type { AdminOrdering } from '@buybuild/contracts/types';
import { setOrderingOpen } from '../../../shared/api/ordering.api';
import { fetchAdminOrdering, saveAdminOrdering } from '../admin.api';

/**
 * The switch for the materials checkout.
 *
 * Closed, buyers see no cart and no delivery, and send enquiries instead. Open,
 * the cart, checkout and delivery appear for everyone. It used to need a new build of the site; now the head admin decides here.
 */
export function OrderingSettingsView() {
  const [saved, setSaved] = useState<AdminOrdering | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setError('');
    fetchAdminOrdering()
      .then((settings) => isCurrent && setSaved(settings))
      .catch(
        (cause: unknown) =>
          isCurrent && setError(cause instanceof Error ? cause.message : 'Could not load the ordering setting.'),
      );
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  const change = async (isOpen: boolean) => {
    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      const next = await saveAdminOrdering({ isOpen });
      setSaved(next);
      setOrderingOpen(next.isOpen);
      setIsConfirming(false);
      setMessage(
        next.isOpen
          ? 'Ordering is on. Buyers see the cart and delivery, and can place orders now.'
          : 'Ordering is off. The cart and delivery are hidden, and buyers can still send enquiries.',
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the ordering setting.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="ordering-settings-view">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">Online ordering</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Shows or hides the cart, checkout and delivery on the website. The mobile app only takes enquiries for now,
          whichever way this is set.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          <span>{error}</span>
          {saved === null && (
            <button
              type="button"
              onClick={() => setAttempt((current) => current + 1)}
              className="min-h-11 px-3 underline cursor-pointer"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold"
        >
          {message}
        </div>
      )}

      {saved === null ? (
        !error && (
          <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
            Loading the ordering setting…
          </p>
        )
      ) : (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4 max-w-2xl">
          <p className="text-lg font-extrabold text-slate-900">
            Ordering is {saved.isOpen ? 'on' : 'off'}
          </p>
          <p className="text-sm text-slate-600">
            {saved.isOpen
              ? 'Every buyer can place an order from their cart and pay online.'
              : 'The cart and delivery are hidden from buyers. They send enquiries to sellers instead. Admins still see the cart, to test it.'}
          </p>

          {!saved.isOpen && !saved.isPaymentReady && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
              Online payment (Cashfree) is not set up on the server yet, so ordering can’t be turned on.
            </p>
          )}

          {isConfirming ? (
            <div role="group" aria-label="Confirm the change" className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              {saved.isOpen ? (
                <p className="text-sm font-semibold text-slate-900">
                  Turn ordering off? New orders and payments stop at once. Orders already paid still have to be delivered.
                </p>
              ) : (
                <>
                  <p className="text-sm font-extrabold text-slate-900">Turn ordering on for every buyer?</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                    <li>The cart and delivery appear on the website. Buyers can place orders and pay real money at once.</li>
                    <li>An order has to be paid online before it can be sent out.</li>
                    <li>A seller with no commission rate stops showing until you set one.</li>
                    <li>Remove the demo sellers first, or buyers can order from them.</li>
                  </ul>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void change(!saved.isOpen)}
                  className="min-h-11 px-5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none"
                >
                  {isSaving ? 'Saving…' : saved.isOpen ? 'Yes, turn it off' : 'Yes, turn it on'}
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsConfirming(false)}
                  className="min-h-11 px-5 bg-white border border-slate-300 text-slate-700 font-extrabold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!saved.isOpen && !saved.isPaymentReady}
              onClick={() => {
                setMessage('');
                setIsConfirming(true);
              }}
              className="min-h-11 px-5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 disabled:cursor-not-allowed text-white font-extrabold text-xs rounded-xl cursor-pointer border-none"
            >
              {saved.isOpen ? 'Turn ordering off' : 'Turn ordering on'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
