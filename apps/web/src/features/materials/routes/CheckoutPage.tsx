import type { MetaFunction } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { Link } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { formatINR } from '@buybuild/utils/formatters';
import { clearCart, removeFromCart, setQuantity, useCart } from '../../../shared/stores/cart.store';
import { useIsHydrated } from '../../../shared/hooks/use-is-hydrated';
import {
  confirmOrderPayment,
  fetchCataloguePage,
  placeOrder,
  startOrderPayment,
} from '../../../shared/api/orders.api';
import { payWithCashfree, type CheckoutOutcome } from '../cashfree-checkout';
import { ApiError } from '../../../shared/api/problem';
import { FREE_DELIVERY_THRESHOLD_PAISE, priceCart } from '../pricing';
import type { Sku } from '@buybuild/contracts/types';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export const meta: MetaFunction = () => [
  { title: 'Checkout — Buy N Build' },
];

/** Waits between tries at confirming a payment Cashfree already took. */
const CONFIRM_RETRY_DELAYS_MS = [1_000, 3_000, 9_000] as const;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A fetch that never reached the server, as opposed to one the server refused. */
const isConnectionLost = (error: unknown) => error instanceof TypeError;

const DELIVERY_SLOTS = [
  'Today, 2 PM – 6 PM',
  'Tomorrow, 8 AM – 12 PM',
  'Tomorrow, 2 PM – 6 PM',
] as const;

interface FormErrors {
  fullName?: string;
  phone?: string;
  pincode?: string;
  address?: string;
}

export function CheckoutPage() {
  const cart = useCart();
  // The cart lives in this browser, so the server cannot know it is empty.
  const isHydrated = useIsHydrated();

  /**
   * Prices come from the server, not from the cart.
   *
   * The cart stores whole SKU objects captured whenever each item was added.
   * The server bills from its own catalogue and ignores anything sent to it, so
   * pricing the summary from the cart would show one number and charge another.
   */
  const [catalogue, setCatalogue] = useState<Sku[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const totals = priceCart(cart, catalogue ?? []);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [slot, setSlot] = useState<string>(DELIVERY_SLOTS[0]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isPlacing, setIsPlacing] = useState(false);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  // 'checking': Cashfree said the payment went through but we could not confirm
  // it yet. The webhook records it regardless, so the buyer is never told that
  // nothing was taken.
  const [paymentState, setPaymentState] = useState<'paid' | 'unpaid' | 'checking'>('unpaid');
  // One key per checkout attempt: the same basket and address retried after a
  // dropped connection reuses it, so the server returns the order it already
  // placed rather than a second one. Anything changed is a new attempt.
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const [isPaying, setIsPaying] = useState(false);

  const place = useSelectedPlace();

  useEffect(() => {
    document.title = 'Checkout — Buy N Build';
  }, []);

  // Only the offers in the basket are priced: the whole catalogue used to come
  // down to price three lines. A key, not the array, so a quantity change does
  // not refetch.
  const offerKey = [...new Set(cart.map((item) => item.sku.offerId))].sort().join(',');

  useEffect(() => {
    if (offerKey === '') {
      setCatalogue([]);
      return;
    }
    let isCurrent = true;
    fetchCataloguePage({ pincode: place.pincode, offerIds: offerKey.split(',') })
      .then((page) => {
        if (!isCurrent) return;
        setCatalogue(page.items);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (isCurrent) setLoadError(error instanceof Error ? error.message : 'Could not load current prices.');
      });
    return () => {
      isCurrent = false;
    };
  // Refetched when the buyer moves: a shelf left over from the last
    // place shows the wrong sellers at the wrong prices.
  }, [place.pincode, offerKey]);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!fullName.trim()) next.fullName = 'Please enter the name for this delivery';
    if (!/^(\+91[-\s]?)?[6-9]\d{9}$/.test(phone.trim().replace(/[-\s]/g, ''))) {
      next.phone = 'Enter a valid 10-digit Indian mobile number';
    }
    if (!/^\d{6}$/.test(pincode.trim())) next.pincode = 'Enter a valid 6-digit pincode';
    if (address.trim().length < 10) next.address = 'Please enter the full site address';
    return next;
  };

  const handlePlaceOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setIsPlacing(true);
    setLoadError('');
    try {
      // Ids and quantities only. Every amount is the server's to decide, and it
      // will refuse anything it cannot price from its own catalogue. The id is
      // the offer's, because a product no longer has one price.
      const request = {
        items: totals.lines.map((line) => ({ offerId: line.offerId, quantity: line.quantity })),
        deliveryName: fullName.trim(),
        deliveryPhone: phone.trim().replace(/[-\s]/g, '').replace(/^\+91/, ''),
        deliveryPincode: pincode.trim(),
        deliveryAddress: address.trim(),
        deliverySlot: slot,
      };
      const payload = JSON.stringify(request);
      if (attempt.current?.payload !== payload) {
        attempt.current = { payload, key: crypto.randomUUID() };
      }
      const order = await placeOrder(request, attempt.current.key);

      // Cleared only after the server confirms. Clearing first would lose the
      // basket on a failed request and leave nothing to retry with.
      setOrderRef(order.orderCode);
      clearCart();

      /**
       * The order exists either way; paying is a separate step.
       *
       * Placing and paying are deliberately not one action. If they were, a
       * customer who abandoned the payment window would lose an order the
       * server had already priced and stored — and would have to fill the
       * whole form again to try paying a second time.
       */
      await attemptPayment(order.orderCode);
    } catch (error) {
      setLoadError(
        isConnectionLost(error)
          ? 'Your connection dropped before we heard back. Press Place order again — you will not get a second order.'
          : error instanceof Error
            ? error.message
            : 'Could not place your order.',
      );
    } finally {
      setIsPlacing(false);
    }
  };

  /**
   * Tries to collect payment for an order that already exists.
   *
   * Every outcome leaves the order intact. Payments not being switched on yet —
   * the client's merchant KYC is still in progress — is not an error the
   * customer should see; it means we collect on delivery, which is what the
   * page has always said.
   */
  const attemptPayment = async (orderCode: string) => {
    setIsPaying(true);
    try {
      const intent = await startOrderPayment(orderCode);
      const outcome = await payWithCashfree(intent);
      // The browser is leaving for Cashfree's own page; the webhook records
      // whatever happens there.
      if (outcome === 'redirected') return;

      // Even a closed popup is checked once: a buyer can pay by UPI and close
      // the window before it says so.
      setPaymentState(await confirmWithRetries(orderCode, outcome));
    } catch {
      // This happened before Cashfree took money — payments switched off, a
      // dropped connection opening it — so the order stands unpaid and we
      // collect on delivery.
      setPaymentState('unpaid');
    } finally {
      setIsPaying(false);
    }
  };

  /**
   * Asks the server, which asks Cashfree, whether the payment went through.
   *
   * After a finished checkout the money has moved, so a failure is retried and
   * never reported as "no payment taken". After a closed popup, Cashfree having
   * no successful payment (402) is the ordinary answer: nothing was taken.
   */
  const confirmWithRetries = async (orderCode: string, outcome: CheckoutOutcome) => {
    for (const delay of [0, ...CONFIRM_RETRY_DELAYS_MS]) {
      await wait(delay);
      try {
        const paid = await confirmOrderPayment({ orderCode });
        return paid.paymentStatus === 'paid' ? ('paid' as const) : ('checking' as const);
      } catch (error) {
        if (outcome === 'closed' && error instanceof ApiError && error.status === 402) {
          return 'unpaid' as const;
        }
        // Tried again below; after the last try the webhook still records it.
      }
    }
    return outcome === 'closed' ? ('unpaid' as const) : ('checking' as const);
  };

  const inputClass =
    'w-full px-4 py-2.5 rounded-xl border border-outline-variant text-sm bg-surface-container-lowest font-medium focus:outline-none focus:ring-2 focus:ring-primary-container';

  // Confirmation replaces the whole page — the cart is gone by this point, so
  // showing the form again would be misleading.
  if (orderRef) {
    return (
      <div className="bg-surface min-h-screen px-4 sm:px-6 lg:px-8 py-14">
        <div className="max-w-2xl mx-auto text-center" data-testid="order-confirmation">
          <MarketplaceIcon name="check" className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-4">
            Order placed
          </h1>
          <p className="text-on-surface-variant text-sm mt-3 leading-relaxed">
            Your order reference is{' '}
            <strong className="text-on-surface font-mono">{orderRef}</strong>. Quote it when
            contacting support about this delivery.
          </p>

          <Card padding="none" className="p-5 mt-6 text-left">
            <p className="text-xs font-bold text-on-surface">Delivering to</p>
            <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
              {fullName}
              <br />
              {address}, {pincode}
              <br />
              {phone}
            </p>
            <p className="text-xs font-bold text-on-surface mt-4">Slot</p>
            <p className="text-sm text-on-surface-variant mt-1">{slot}</p>
          </Card>

          {/*
            Says what actually happened rather than always claiming nothing was
            taken. An order can now be paid or not, and telling a customer who
            just paid that no payment was taken is the fastest way to get a
            support call and a chargeback.
          */}
          {isPaying ? (
            <p role="status" className="text-xs font-bold text-on-surface-variant mt-6">
              Waiting for the payment to finish…
            </p>
          ) : paymentState === 'paid' ? (
            <p
              data-testid="order-paid"
              className="text-xs font-bold text-emerald-700 mt-6 leading-relaxed"
            >
              Payment received. We will call to confirm stock before dispatch.
            </p>
          ) : paymentState === 'checking' ? (
            <p
              role="status"
              data-testid="order-payment-checking"
              className="text-xs font-bold text-on-surface mt-6 leading-relaxed"
            >
              Your payment went through and we are confirming it. It will show as paid in your
              account within a few minutes — please do not pay again.
            </p>
          ) : (
            <p
              data-testid="order-unpaid"
              className="text-xs text-on-surface-variant mt-6 leading-relaxed"
            >
              No payment has been taken. A member of the team will call to confirm stock and
              collect payment before dispatch.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center mt-7">
            <Link to="/materials">
              <Button variant="primary" size="lg">
                Continue shopping
              </Button>
            </Link>
            <Link to="/account">
              <Button variant="outline" size="lg">
                Go to my account
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isHydrated) {
    return (
      <div className="bg-surface min-h-screen px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-container-max mx-auto">
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface">Checkout</h1>
          <p role="status" className="mt-4 text-sm font-bold text-on-surface-variant">
            Loading your cart…
          </p>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="bg-surface min-h-screen px-4 sm:px-6 lg:px-8 py-14">
        <h1 className="sr-only">Checkout</h1>
        <div className="max-w-xl mx-auto" data-testid="checkout-empty">
          <EmptyState
            icon={<MarketplaceIcon name="cart" className="h-7 w-7" />}
            title="Your cart is empty"
            description="Add cement, steel, plywood or fittings from the materials marketplace and they will show up here."
            action={
              <Link to="/materials">
                <Button variant="primary" size="lg">
                  Browse materials
                </Button>
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const remainingForFreeDelivery = FREE_DELIVERY_THRESHOLD_PAISE - totals.subtotalPaise;

  return (
    <div className="bg-surface min-h-screen">
      <header className="px-4 sm:px-6 lg:px-8 py-8 border-b border-outline-variant">
        <div className="max-w-container-max mx-auto">
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface">Checkout</h1>
          <p className="text-on-surface-variant text-sm mt-1">
            {cart.length} {cart.length === 1 ? 'item' : 'items'} · scheduled site delivery
          </p>
        </div>
      </header>

      <form
        onSubmit={handlePlaceOrder}
        className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-3 gap-8"
      >
        <div className="lg:col-span-2 space-y-8">
          <section aria-labelledby="items-heading">
            <h2 id="items-heading" className="font-heading font-black text-lg text-on-surface">
              Your items
            </h2>

            <ul className="mt-4 space-y-3" data-testid="checkout-items">
              {cart.map(({ sku, quantity }) => {
                // The priced line is what will be billed; the cart entry only
                // supplies the controls' identity and the fallback name while
                // the catalogue is still loading.
                const line = totals.lines.find((entry) => entry.skuCode === sku.id);
                const unitPricePaise = line?.unitPricePaise ?? sku.pricePaise;

                return (
                <li key={sku.id}>
                  <Card padding="none" className="p-4 flex flex-wrap items-center gap-4">
                    <div className="min-w-0 grow">
                      <p className="font-bold text-sm text-on-surface">{sku.name}</p>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        {sku.brand} ·{' '}
                        {line?.wasPricePaise !== undefined && (
                          <s className="text-on-surface-variant/70">
                            {formatINR(line.wasPricePaise)}
                          </s>
                        )}{' '}
                        {formatINR(unitPricePaise)} per {sku.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <label htmlFor={`qty-${sku.id}`} className="sr-only">
                        Quantity for {sku.name}
                      </label>
                      <input
                        id={`qty-${sku.id}`}
                        type="number"
                        min={1}
                        value={quantity}
                        onChange={(e) => setQuantity(sku.id, Number(e.target.value))}
                        className="w-20 px-3 py-2 rounded-lg border border-outline-variant text-sm font-bold text-center bg-surface-container-lowest"
                      />
                      <span className="text-xs text-on-surface-variant">{sku.unit}</span>
                    </div>

                    <p className="font-black text-sm text-on-surface w-24 text-right">
                      {formatINR(unitPricePaise * quantity)}
                    </p>

                    <button
                      type="button"
                      onClick={() => removeFromCart(sku.id)}
                      aria-label={`Remove ${sku.name}`}
                      className="text-xs font-bold text-error hover:underline"
                    >
                      Remove
                    </button>
                  </Card>
                </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="delivery-heading">
            <h2 id="delivery-heading" className="font-heading font-black text-lg text-on-surface">
              Delivery details
            </h2>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="fullName" className="block text-xs font-bold text-on-surface">
                  Name on site <span className="text-error">*</span>
                </label>
                <input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                />
                {errors.fullName && (
                  <p role="alert" className="text-xs font-bold text-error">
                    {errors.fullName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="phone" className="block text-xs font-bold text-on-surface">
                  Mobile number <span className="text-error">*</span>
                </label>
                <input
                  id="phone"
                  inputMode="tel"
                  placeholder="98450 12345"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={inputClass}
                />
                {errors.phone && (
                  <p role="alert" className="text-xs font-bold text-error">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pincode" className="block text-xs font-bold text-on-surface">
                  Pincode <span className="text-error">*</span>
                </label>
                <input
                  id="pincode"
                  inputMode="numeric"
                  placeholder="580021"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className={inputClass}
                />
                {errors.pincode && (
                  <p role="alert" className="text-xs font-bold text-error">
                    {errors.pincode}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="slot" className="block text-xs font-bold text-on-surface">
                  Delivery slot
                </label>
                <select
                  id="slot"
                  value={slot}
                  onChange={(e) => setSlot(e.target.value)}
                  className={inputClass}
                >
                  {DELIVERY_SLOTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="address" className="block text-xs font-bold text-on-surface">
                  Site address <span className="text-error">*</span>
                </label>
                <textarea
                  id="address"
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={inputClass}
                />
                {errors.address && (
                  <p role="alert" className="text-xs font-bold text-error">
                    {errors.address}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        <aside className="lg:col-span-1">
          <Card padding="none" className="p-5 lg:sticky lg:top-24">
            <h2 className="font-heading font-black text-base text-on-surface">Order summary</h2>

            <dl className="mt-4 space-y-2 text-sm" data-testid="order-summary">
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">Subtotal</dt>
                <dd className="font-bold text-on-surface">{formatINR(totals.subtotalPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">GST</dt>
                <dd className="font-bold text-on-surface">{formatINR(totals.gstPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">Delivery</dt>
                <dd className="font-bold text-on-surface">
                  {totals.deliveryPaise === 0 ? 'Free' : formatINR(totals.deliveryPaise)}
                </dd>
              </div>
              <div className="flex justify-between pt-3 mt-1 border-t border-outline-variant">
                <dt className="font-black text-on-surface">Total</dt>
                <dd
                  data-testid="order-total"
                  className="font-black text-lg text-on-surface"
                >
                  {formatINR(totals.totalPaise)}
                </dd>
              </div>
            </dl>

            {remainingForFreeDelivery > 0 && (
              <p className="text-xs text-on-surface-variant mt-3 leading-relaxed">
                Add {formatINR(remainingForFreeDelivery)} more for free delivery.
              </p>
            )}

            {totals.warnings.length > 0 && (
              <ul
                role="status"
                data-testid="checkout-warnings"
                className="mt-4 space-y-1.5 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3"
              >
                {totals.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}

            {loadError && (
              <p
                role="alert"
                data-testid="checkout-error"
                className="mt-4 text-xs font-bold text-error bg-error-container/40 border border-error/30 rounded-xl p-3"
              >
                {loadError}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isPlacing || catalogue === null || totals.lines.length === 0}
              isLoading={isPlacing}
              className="w-full mt-5"
            >
              {catalogue === null ? 'Loading prices…' : 'Place order'}
            </Button>

            <p className="text-xs text-on-surface-variant mt-3 leading-relaxed">
              No payment is taken online. We call to confirm stock and collect payment before
              dispatch.
            </p>
          </Card>
        </aside>
      </form>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default CheckoutPage;
