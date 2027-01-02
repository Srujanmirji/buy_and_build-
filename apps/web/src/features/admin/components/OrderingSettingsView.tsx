import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { AdminOrdering, AdminSeller } from '@buybuild/contracts/types';
import { setOrderingOpen } from '../../../shared/api/ordering.api';
import { fetchAdminOrdering, fetchSellers, saveAdminOrdering } from '../admin.api';
import { isHiddenByOpening } from '../seller-trading';

/** The live shops that opening would hide; 'unknown' when the list could not be read. */
type ShopCheck = AdminSeller[] | 'checking' | 'unknown';

const SHOPS_NAMED = 5;

/**
 * The switch for the materials checkout.
 *
 * Closed, buyers see no cart and no delivery, and send enquiries instead. Open,
 * the cart, checkout and delivery appear for everyone. It used to need a new
 * build of the site; now the head admin decides here.
 */
export function OrderingSettingsView() {
  const [saved, setSaved] = useState<AdminOrdering | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [shops, setShops] = useState<ShopCheck>('checking');
  const [attempt, setAttempt] = useState(0);
  const confirmRef = useRef<HTMLDivElement>(null);
  const switchRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  /** The number of the shop check whose answer counts. */
  const latestCheck = useRef(0);

  // The button pressed is taken off the page each time, and keyboard focus
  // with it: follow the question, then come back to the switch.
  useEffect(() => {
    if (isConfirming) confirmRef.current?.focus();
    else if (wasConfirming.current) switchRef.current?.focus();
    wasConfirming.current = isConfirming;
  }, [isConfirming]);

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

  const checkShops = () => {
    setShops('checking');
    // A check started before this one was cancelled with its question.
    const check = ++latestCheck.current;
    fetchSellers()
      .then((sellers) => check === latestCheck.current && setShops(sellers.filter(isHiddenByOpening)))
      .catch(() => check === latestCheck.current && setShops('unknown'));
  };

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
            <div
              ref={confirmRef}
              tabIndex={-1}
              role="group"
              aria-label="Confirm the change"
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
            >
              {saved.isOpen ? (
                <p className="text-sm font-semibold text-slate-900">
                  Turn ordering off? No new order or payment can be started. A payment already started can still finish for
                  up to 30 minutes, and paid orders still have to be delivered.
                </p>
              ) : (
                <>
                  <p className="text-sm font-extrabold text-slate-900">Turn ordering on for every buyer?</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                    <li>The cart and delivery appear on the website. Buyers can place orders and pay real money at once.</li>
                    <li>An order has to be paid online before it can be sent out.</li>
                    <li>Remove the demo sellers first, or buyers can order from them.</li>
                  </ul>
                  <ShopsWithNoRate shops={shops} />
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSaving || (!saved.isOpen && shops === 'checking')}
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
              ref={switchRef}
              type="button"
              disabled={!saved.isOpen && !saved.isPaymentReady}
              onClick={() => {
                setMessage('');
                setIsConfirming(true);
                if (!saved.isOpen) checkShops();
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

/**
 * Shops are approved without a commission rate while buyers only enquire, and
 * every one of them leaves the shelves when ordering opens.
 */
function ShopsWithNoRate({ shops }: { shops: ShopCheck }) {
  const link = (text: string) => (
    <Link
      to="/admin?tab=sellers&sellers=needs_commission"
      className="inline-flex min-h-11 items-center font-extrabold text-slate-900 underline"
    >
      {text}
    </Link>
  );

  if (shops === 'checking') {
    return (
      <p role="status" className="text-sm text-slate-700">
        Checking which shops have no commission rate…
      </p>
    );
  }
  if (shops === 'unknown') {
    return (
      <div role="alert" className="text-sm text-rose-900">
        <p className="font-semibold">
          We could not check which shops have no commission rate. Those shops disappear from the website and the app
          when ordering opens.
        </p>
        {link('See shops with no rate')}
      </div>
    );
  }
  if (shops.length === 0) {
    return <p className="text-sm text-slate-700">Every live shop has a commission rate, so none will be hidden.</p>;
  }

  const names = shops.slice(0, SHOPS_NAMED).map((shop) => shop.businessName);
  const more = shops.length - names.length;
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
      <p className="font-extrabold">
        {shops.length === 1
          ? '1 live shop has no commission rate. It will disappear from the website and the app.'
          : `${shops.length} live shops have no commission rate. They will disappear from the website and the app.`}
      </p>
      <p className="mt-1">
        {names.join(', ')}
        {more > 0 ? ` and ${more} more` : ''}
      </p>
      {link(shops.length === 1 ? 'Set its rate first' : 'Set their rates first')}
    </div>
  );
}
