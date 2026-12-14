import type { MetaFunction } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { Link } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { formatINR } from '@buybuild/utils/formatters';
import { removeFromCart, setQuantity, useCart } from '../../../shared/stores/cart.store';
import { useIsHydrated } from '../../../shared/hooks/use-is-hydrated';
import { ApiError } from '../../../shared/api/problem';
import {
  fetchCataloguePage,
  placeOrder,
  startOrderPayment,
} from '../../../shared/api/orders.api';
import {
  confirmPaymentWithRetries,
  payWithCashfree,
  type CheckoutOutcome,
  type PaymentState,
} from '../../../shared/lib/cashfree-checkout';
import { priceCart, type PricedLine } from '../pricing';
import type { OrderQuote, Sku } from '@buybuild/contracts/types';
import { useDeliveryQuotes, type DeliveryQuote } from '../use-delivery-quotes';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export const meta: MetaFunction = () => [
  { title: 'Checkout — Buy N Build' },
];

/** A fetch that never reached the server, as opposed to one the server refused. */
const isConnectionLost = (error: unknown) => error instanceof TypeError;

/** The server cancels an order left unpaid this long (orders.service.ts UNPAID_ORDER_DAYS). */
const UNPAID_ORDER_DAYS = 3;

/** "A", "A and B", "A, B and C". */
const listOf = (names: readonly string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

const DELIVERY_SLOTS = [
  'Today, 2 PM – 6 PM',
  'Tomorrow, 8 AM – 12 PM',
  'Tomorrow, 2 PM – 6 PM',
] as const;

/** One order the server created: a basket becomes one of these per seller. */
interface PlacedOrder {
  orderCode: string;
  sellerName: string;
}

interface FormErrors {
  fullName?: string;
  phone?: string;
  pincode?: string;
  address?: string;
}

const PAYMENT_METHODS = [
  {
    id: 'cod',
    label: 'Pay on delivery',
    note: 'Our team calls to confirm stock, then you pay when it arrives.',
    available: true,
  },
  { id: 'upi', label: 'UPI', note: 'Pay with any UPI app.', available: false },
  { id: 'card', label: 'Credit or debit card', note: 'Visa, Mastercard and RuPay.', available: false },
  { id: 'netbanking', label: 'Net banking', note: 'Pay from your bank account.', available: false },
] as const;

/** A numbered section heading, so the page reads as steps from top to bottom. */
function StepHeading({ id, step, title }: { id: string; step: number; title: string }) {
  return (
    <h2 id={id} className="flex items-center gap-3 font-heading font-black text-lg text-on-surface">
      <span
        aria-hidden
        className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-black text-on-primary"
      >
        {step}
      </span>
      {title}
    </h2>
  );
}

const ORDER_STAGES = ['Placed', 'Confirmed', 'Dispatched', 'Delivered'] as const;

/** The order API's own limit on one line (zPlaceOrderLine). */
const MAX_LINE_QUANTITY = 10_000;
const isOrderable = (quantity: number) =>
  Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_LINE_QUANTITY;

/**
 * One checkout line's quantity box.
 *
 * It holds what the buyer is typing. Tied straight to the cart, a cleared box
 * snapped back to the old number, so deleting 5 and typing 12 ordered 512.
 *
 * Each whole number from 1 to the API's limit reaches the cart as it is typed,
 * so the totals follow along. Typing passes through shorter numbers on the way
 * (15000 is 1, 15, 150, 1500 first), so leaving the box with something it
 * cannot order puts back the quantity from before the edit, not the last
 * number that happened to be valid. Removing a line is the Remove button's
 * job, not an empty box's.
 */
function LineQuantity({ id, line }: { id: string; line: PricedLine }) {
  const [draft, setDraft] = useState(String(line.quantity));
  const beforeEdit = useRef(line.quantity);
  // The cart can change outside this box too (the drawer, another tab).
  const [shown, setShown] = useState(line.quantity);
  if (shown !== line.quantity) {
    setShown(line.quantity);
    setDraft(String(line.quantity));
  }

  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      required
      min={1}
      max={MAX_LINE_QUANTITY}
      value={draft}
      onFocus={() => {
        beforeEdit.current = line.quantity;
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const next = Number(e.target.value);
        if (isOrderable(next)) setQuantity(line, next);
      }}
      onBlur={() => {
        const kept = isOrderable(Number(draft)) ? line.quantity : beforeEdit.current;
        if (kept !== line.quantity) setQuantity(line, kept);
        setDraft(String(kept));
      }}
      className="w-20 px-3 py-2 rounded-lg border border-outline-variant text-sm font-bold text-center bg-surface-container-lowest"
    />
  );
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
  // Apart from loadError: placing removes items from the cart, which refetches
  // prices, and that refetch clears loadError. A message about which orders
  // went through must survive it.
  const [placeError, setPlaceError] = useState('');
  const totals = priceCart(cart, catalogue ?? []);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [slot, setSlot] = useState<string>(DELIVERY_SLOTS[0]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isPlacing, setIsPlacing] = useState(false);
  const [placedOrders, setPlacedOrders] = useState<PlacedOrder[]>([]);
  // Orders placed before a seller failed, kept across retries until every
  // seller is placed: they are confirmed and paid with the rest, or from the
  // buyer's orders. Starting each attempt empty lost them from the page.
  const [placedSoFar, setPlacedSoFar] = useState<PlacedOrder[]>([]);
  // Once anything is placed, every order from this checkout goes to the same
  // address: the confirmation shows one, and a placed order can't be changed here.
  const isDeliveryLocked = placedSoFar.length > 0;
  // Also while placing: each seller's request is sent in turn, and an edit
  // mid-way would send the rest somewhere else.
  const isDeliveryFrozen = isDeliveryLocked || isPlacing;
  const lockNoteId = 'delivery-locked-note';
  const placedOnlyRef = useRef<HTMLHeadingElement>(null);
  // By order code. 'checking': Cashfree said the payment went through but we
  // could not confirm it yet. The webhook records it regardless, so the buyer
  // is never told that nothing was taken.
  const [payments, setPayments] = useState<Record<string, PaymentState>>({});
  // One key per seller's order, by what is sent: the same order retried after a
  // dropped connection reuses its key, so the server returns the order it
  // already placed rather than a second one. Anything changed is a new attempt.
  const attemptKeys = useRef(new Map<string, string>());
  const [isPaying, setIsPaying] = useState(false);

  const quotes = useDeliveryQuotes(totals.groups, pincode);
  const quoted = quotes.flatMap((quote) => (quote?.kind === 'quoted' ? [quote.quote] : []));
  // Until every seller is quoted, the summary keeps saying delivery is added later.
  const isAllQuoted = totals.groups.length > 0 && quoted.length === totals.groups.length;
  const quotedSum = (pick: (quote: OrderQuote) => number) =>
    quoted.reduce((sum, quote) => sum + pick(quote), 0);
  // A refusal is the answer placing would get, so there is no point offering it.
  const isRefused = quotes.some((quote) => quote?.kind === 'refused');

  const place = useSelectedPlace();

  useEffect(() => {
    document.title = 'Checkout — Buy N Build';
  }, []);

  // The buyer removed what failed and the form went away under them: move
  // focus to what is left to say, so it is read out and they are not lost.
  const isPlacedOnly = isHydrated && cart.length === 0 && placedSoFar.length > 0;
  useEffect(() => {
    if (isPlacedOnly) placedOnlyRef.current?.focus();
  }, [isPlacedOnly]);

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
    setPlaceError('');
    const placed: PlacedOrder[] = [...placedSoFar];
    let failedAt = -1;
    try {
      /**
       * One order per seller, from the one basket.
       *
       * Each seller ships from their own depot with their own delivery, driver
       * and payout, and the server refuses an order that mixes them. Splitting
       * here lets the buyer fill one cart and fill in the form once.
       *
       * Ids and quantities only. Every amount is the server's to decide, and it
       * will refuse anything it cannot price from its own catalogue.
       */
      // What was on screen when Place order was pressed, the same for every seller.
      const delivery = {
        deliveryName: fullName.trim(),
        deliveryPhone: phone.trim().replace(/[-\s]/g, '').replace(/^\+91/, ''),
        deliveryPincode: pincode.trim(),
        deliveryAddress: address.trim(),
        deliverySlot: slot,
      };
      for (const [index, group] of totals.groups.entries()) {
        failedAt = index;
        const request = {
          items: group.lines.map((line) => ({ offerId: line.offerId, quantity: line.quantity })),
          ...delivery,
        };
        const payload = JSON.stringify(request);
        let key = attemptKeys.current.get(payload);
        if (!key) {
          key = crypto.randomUUID();
          attemptKeys.current.set(payload, key);
        }
        const order = await placeOrder(request, key);
        // Placed: its key is done with. Kept, the same items ordered again
        // in this visit would send it, and get this order back, not a new one.
        // A failed seller's key stays, so retrying it can't place it twice.
        attemptKeys.current.delete(payload);

        placed.push({ orderCode: order.orderCode, sellerName: group.sellerName });
        // Removed only once the server confirms this seller's order. Clearing
        // first would lose the basket on a failed request and leave nothing to
        // retry with, and a later seller failing must not lose this one's items
        // from the order history or double-order them on a retry.
        for (const line of group.lines) removeFromCart(line);
      }

      setPlacedOrders(placed);
      /**
       * The orders exist either way; paying is a separate step.
       *
       * Placing and paying are deliberately not one action. If they were, a
       * customer who abandoned the payment window would lose orders the server
       * had already priced and stored.
       */
      await payOrders(placed);
    } catch (error) {
      const reason = isConnectionLost(error)
        ? 'Your connection dropped before we heard back. Press Place order again — you will not get a second order.'
        : error instanceof Error
          ? error.message
          : 'Could not place your order.';
      setPlacedSoFar(placed);
      if (placed.length === 0) {
        setPlaceError(reason);
      } else {
        // Some orders went through: they are listed above, as placed. Say who
        // failed, and who was never tried, so nobody orders anything twice.
        const failed = totals.groups[failedAt]?.sellerName ?? 'one seller';
        const untried = totals.groups.slice(failedAt + 1).map((group) => group.sellerName);
        const done = listOf(placed.map((order) => `${order.orderCode} (${order.sellerName})`));
        setPlaceError(
          `${done} ${placed.length === 1 ? 'is' : 'are'} placed. ` +
            (isConnectionLost(error)
              ? `We didn’t hear back about the order from ${failed}: ${reason} `
              : `The order from ${failed} couldn’t be placed: ${reason} `) +
            (untried.length > 0
              ? `${listOf(untried)} ${untried.length === 1 ? 'wasn’t' : 'weren’t'} tried yet. `
              : '') +
            'Those items are still in your cart — Place order again won’t place the others twice.',
        );
      }
    } finally {
      setIsPlacing(false);
    }
  };

  /**
   * Tries to collect payment through Cashfree for orders that already exist,
   * one at a time.
   *
   * Every outcome leaves the orders intact. Payments not being switched on is
   * not an error the customer should see; it means we collect on delivery,
   * which is what the page has always said. Closing the window stops the rest:
   * asking again for the next seller would feel like being chased. A redirect
   * to Cashfree's own page stops it too, since the browser is leaving; the
   * webhook records whatever happens there, and the rest are paid on delivery.
   */
  const payOrders = async (orders: PlacedOrder[]) => {
    setIsPaying(true);
    try {
      for (const order of orders) {
        let outcome: CheckoutOutcome;
        try {
          const intent = await startOrderPayment(order.orderCode);
          outcome = await payWithCashfree(intent);
        } catch (error) {
          // An earlier order of this visit may have been paid or cancelled
          // from the buyer's orders meanwhile, as the page invited.
          if (error instanceof ApiError && error.code === 'ALREADY_PAID') {
            setPayments((current) => ({ ...current, [order.orderCode]: 'paid' }));
            continue;
          }
          if (error instanceof ApiError && error.code === 'ORDER_CANCELLED') {
            setPlacedOrders((current) => current.filter((placed) => placed.orderCode !== order.orderCode));
            continue;
          }
          // This happened before Cashfree took money — payments switched off,
          // a dropped connection opening it — so this order stands unpaid and
          // is collected on delivery. The next may still go through.
          continue;
        }
        if (outcome === 'redirected') return;

        // Even a closed popup is checked once: a buyer can pay by UPI and
        // close the window before it says so.
        const state = await confirmPaymentWithRetries(order.orderCode, outcome);
        setPayments((current) => ({ ...current, [order.orderCode]: state }));
        if (outcome === 'closed') return;
      }
    } finally {
      setIsPaying(false);
    }
  };

  const paymentOf = (orderCode: string): PaymentState => payments[orderCode] ?? 'unpaid';
  const allPaid =
    placedOrders.length > 0 && placedOrders.every((order) => paymentOf(order.orderCode) === 'paid');
  const anyChecking = placedOrders.some((order) => paymentOf(order.orderCode) === 'checking');
  const anyUnknown = placedOrders.some((order) => paymentOf(order.orderCode) === 'unknown');
  const anyUnapplied = placedOrders.some((order) => paymentOf(order.orderCode) === 'unapplied');
  // A paid order becomes confirmed, which the order history shows, and the
  // buyer is notified. Which order is meant, when the basket was split.
  const unsureOrder =
    placedOrders.length > 1 ? 'the order marked “Payment not confirmed yet”' : 'this order';

  const inputClass =
    'w-full px-4 py-2.5 rounded-xl border border-outline-variant text-sm bg-surface-container-lowest font-medium focus:outline-none focus:ring-2 focus:ring-primary-container read-only:bg-surface-container-low read-only:text-on-surface-variant disabled:bg-surface-container-low disabled:text-on-surface-variant';

  // Confirmation replaces the whole page — the cart is gone by this point, so
  // showing the form again would be misleading.
  if (placedOrders.length > 0) {
    return (
      <div className="bg-surface min-h-screen px-4 sm:px-6 lg:px-8 py-14">
        <div className="max-w-2xl mx-auto text-center" data-testid="order-confirmation">
          <MarketplaceIcon name="check" className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-4">
            Order placed
          </h1>
          {placedOrders.length === 1 ? (
            <p className="text-on-surface-variant text-sm mt-3 leading-relaxed">
              Your order reference is{' '}
              <strong className="text-on-surface font-mono">{placedOrders[0].orderCode}</strong>.
              Quote it when contacting support about this delivery.
            </p>
          ) : (
            <p className="text-on-surface-variant text-sm mt-3 leading-relaxed">
              Your basket was split into {placedOrders.length} orders, one per seller. Each is
              delivered separately. Quote its reference when contacting support.
            </p>
          )}
          {placedOrders.length > 1 && (
            <ul className="mt-3 space-y-1.5 text-sm" data-testid="placed-orders">
              {placedOrders.map((order) => (
                <li key={order.orderCode} className="text-on-surface-variant">
                  <strong className="text-on-surface font-mono">{order.orderCode}</strong>
                  {' · '}
                  {order.sellerName}
                  {' · '}
                  {
                    {
                      paid: 'Paid',
                      checking: 'Confirming payment',
                      unknown: 'Payment not confirmed yet',
                      unpaid: 'Not paid yet',
                      unapplied: 'Payment to be refunded',
                    }[paymentOf(order.orderCode)]
                  }
                </li>
              ))}
            </ul>
          )}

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

          <ol
            aria-label="What happens next"
            data-testid="order-stages"
            className="mx-auto mt-6 flex max-w-md items-center justify-between text-[11px] font-bold"
          >
            {ORDER_STAGES.map((stage, position) => (
              <li
                key={stage}
                aria-current={position === 0 ? 'step' : undefined}
                className={`flex flex-1 flex-col items-center gap-1 ${
                  position === 0 ? 'text-emerald-700' : 'text-on-surface-variant'
                }`}
              >
                <span
                  aria-hidden
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] ${
                    position === 0
                      ? 'bg-emerald-600 text-white'
                      : 'border border-outline-variant bg-surface-container-lowest'
                  }`}
                >
                  {position === 0 ? '✓' : position + 1}
                </span>
                {stage}
              </li>
            ))}
          </ol>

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
          ) : allPaid ? (
            <p
              data-testid="order-paid"
              className="text-xs font-bold text-emerald-700 mt-6 leading-relaxed"
            >
              Payment received. We will call to confirm stock before dispatch.
            </p>
          ) : anyUnapplied ? (
            <p
              role="status"
              data-testid="order-payment-unapplied"
              className="text-xs font-bold text-on-surface mt-6 leading-relaxed"
            >
              A payment couldn&rsquo;t be applied to{' '}
              {placedOrders.length > 1 ? 'the order marked “Payment to be refunded”' : 'this order'}, so
              we&rsquo;ll refund it — you don&rsquo;t need to do anything, and please do not pay again.
            </p>
          ) : anyChecking ? (
            <p
              role="status"
              data-testid="order-payment-checking"
              className="text-xs font-bold text-on-surface mt-6 leading-relaxed"
            >
              Your payment went through and we are confirming it. It will show as paid in your
              account within a few minutes — please do not pay again.
            </p>
          ) : anyUnknown ? (
            <p
              role="status"
              data-testid="order-payment-unknown"
              className="text-xs font-bold text-on-surface mt-6 leading-relaxed"
            >
              We could not check your payment yet. If money left your account, {unsureOrder} will
              show as confirmed in your account and we will send you a notification — please do not
              pay again. If it did not, you can pay for it or cancel it from your orders. An order not
              paid within 3 days is cancelled.
            </p>
          ) : placedOrders.some((order) => paymentOf(order.orderCode) === 'paid') ? (
            <p
              data-testid="order-part-paid"
              className="text-xs text-on-surface-variant mt-6 leading-relaxed"
            >
              Payment received for the orders marked paid. You can pay for the rest, or cancel them,
              from{' '}
              <Link
                to="/account/orders"
                className="font-bold text-primary underline underline-offset-2"
              >
                your orders
              </Link>
              . An order not paid within 3 days is cancelled.
            </p>
          ) : (
            <p
              data-testid="order-unpaid"
              className="text-xs text-on-surface-variant mt-6 leading-relaxed"
            >
              No payment has been taken. You can pay for{' '}
              {placedOrders.length > 1 ? 'these orders' : 'this order'}, or cancel{' '}
              {placedOrders.length > 1 ? 'them' : 'it'}, from{' '}
              <Link to="/account/orders" className="font-bold text-primary underline underline-offset-2">
                your orders
              </Link>
              . An order not paid within 3 days is cancelled.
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

  if (cart.length === 0 && placedSoFar.length > 0) {
    // The buyer took out what failed: the orders that went through still need paying.
    return (
      <div className="bg-surface min-h-screen px-4 sm:px-6 lg:px-8 py-14">
        <h1 className="sr-only">Checkout</h1>
        <div className="max-w-xl mx-auto space-y-4 text-center" data-testid="checkout-placed-only">
          <h2 ref={placedOnlyRef} tabIndex={-1} className="text-sm font-bold text-on-surface focus:outline-none">
            Placed: {placedSoFar.map((order) => order.orderCode).join(', ')}. Nothing else is left to
            check out.
          </h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            They&rsquo;re waiting for payment, and are cancelled if not paid within{' '}
            {UNPAID_ORDER_DAYS} days.
          </p>
          <Link
            to="/account/orders"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Pay for your orders
          </Link>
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
          <section aria-labelledby="delivery-heading">
            <StepHeading id="delivery-heading" step={1} title="Delivery details" />
            {isDeliveryLocked && (
              <p id={lockNoteId} className="mt-2 text-xs text-on-surface-variant leading-relaxed">
                Used for the orders already placed. To deliver somewhere else, cancel them from{' '}
                <Link to="/account/orders" className="font-bold text-primary underline underline-offset-2">
                  your orders
                </Link>{' '}
                and start again.
              </p>
            )}

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="fullName" className="block text-xs font-bold text-on-surface">
                  Name on site <span className="text-error">*</span>
                </label>
                <input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  readOnly={isDeliveryFrozen}
                  aria-describedby={isDeliveryLocked ? lockNoteId : undefined}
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
                  readOnly={isDeliveryFrozen}
                  aria-describedby={isDeliveryLocked ? lockNoteId : undefined}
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
                  readOnly={isDeliveryFrozen}
                  aria-describedby={isDeliveryLocked ? lockNoteId : undefined}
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
                  disabled={isDeliveryFrozen}
                  aria-describedby={isDeliveryLocked ? lockNoteId : undefined}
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
                  readOnly={isDeliveryFrozen}
                  aria-describedby={isDeliveryLocked ? lockNoteId : undefined}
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

          <section aria-labelledby="items-heading">
            <StepHeading id="items-heading" step={2} title="Review your items" />

            {catalogue === null ? (
              <p role="status" className="mt-4 text-sm text-on-surface-variant">
                Loading current prices…
              </p>
            ) : (
              <div className="mt-4 space-y-6" data-testid="checkout-items">
                {totals.groups.length > 1 && (
                  <p
                    data-testid="split-note"
                    className="text-xs text-on-surface-variant leading-relaxed bg-surface-container-low rounded-xl p-3"
                  >
                    These items come from {totals.groups.length} sellers. You check out once;
                    each seller delivers their own items, so they can arrive on different days.
                  </p>
                )}

                {totals.groups.map((group, index) => {
                  const quote = quotes[index];
                  return (
                    <div key={group.sellerKey} data-testid="seller-group">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-bold text-sm text-on-surface">
                          Sold by {group.sellerName}
                        </h3>
                        <GroupDelivery quote={quote} />
                      </div>
                      {quote?.kind === 'refused' && (
                        <p role="alert" className="mt-1 text-xs font-bold text-error">
                          {quote.message} Remove these items or change the pincode.
                        </p>
                      )}

                      <ul className="mt-2 space-y-3">
                        {group.lines.map((line) => {
                          const quantityId = `qty-${line.offerId}`;

                          return (
                            <li key={line.offerId}>
                              <Card
                                padding="none"
                                className="p-4 flex flex-wrap items-center gap-4"
                              >
                                <div className="min-w-0 grow">
                                  <p className="font-bold text-sm text-on-surface">{line.name}</p>
                                  <p className="text-xs text-on-surface-variant mt-0.5">
                                    {line.wasPricePaise !== undefined && (
                                      <s className="text-on-surface-variant/70">
                                        {formatINR(line.wasPricePaise)}
                                      </s>
                                    )}{' '}
                                    {formatINR(line.unitPricePaise)} per {line.unit}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2">
                                  <label htmlFor={quantityId} className="sr-only">
                                    Quantity for {line.name}
                                  </label>
                                  <LineQuantity id={quantityId} line={line} />
                                  <span className="text-xs text-on-surface-variant">
                                    {line.unit}
                                  </span>
                                </div>

                                <p className="font-black text-sm text-on-surface w-24 text-right">
                                  {formatINR(line.subtotalPaise)}
                                </p>

                                <button
                                  type="button"
                                  onClick={() => removeFromCart(line)}
                                  aria-label={`Remove ${line.name}`}
                                  className="text-xs font-bold text-error hover:underline"
                                >
                                  Remove
                                </button>
                              </Card>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-labelledby="payment-heading" data-testid="payment-methods">
            <StepHeading id="payment-heading" step={3} title="Payment" />

            {/* Choosing how to pay is not wired up yet. Only paying on delivery
                is real, so it is the only choice that can be picked; the rest
                say they are coming rather than pretending to work. */}
            <fieldset className="mt-4 space-y-2">
              <legend className="sr-only">Payment method</legend>
              {PAYMENT_METHODS.map((method) => (
                <label
                  key={method.id}
                  className={`flex items-center gap-3 rounded-xl border p-4 text-sm ${
                    method.available
                      ? 'border-primary bg-primary/5 cursor-pointer'
                      : 'border-outline-variant bg-surface-container-low text-on-surface-variant cursor-not-allowed'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value={method.id}
                    defaultChecked={method.available}
                    disabled={!method.available}
                    className="h-4 w-4"
                  />
                  <span className="grow">
                    <span className="block font-bold text-on-surface">{method.label}</span>
                    <span className="block text-xs text-on-surface-variant">{method.note}</span>
                  </span>
                  {!method.available && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-900">
                      Coming soon
                    </span>
                  )}
                </label>
              ))}
            </fieldset>
          </section>
        </div>

        <aside className="lg:col-span-1">
          <Card padding="none" className="p-5 lg:sticky lg:top-24">
            <h2 className="font-heading font-black text-base text-on-surface">Order summary</h2>

            <dl className="mt-4 space-y-2 text-sm" data-testid="order-summary">
              {/* Once every seller is quoted, every figure is the server's: the
                  quote runs the code that prices the order. */}
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">Subtotal</dt>
                <dd className="font-bold text-on-surface">
                  {formatINR(isAllQuoted ? quotedSum((q) => q.subtotalPaise) : totals.subtotalPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">GST</dt>
                <dd className="font-bold text-on-surface">
                  {formatINR(isAllQuoted ? quotedSum((q) => q.gstPaise) : totals.gstPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">Delivery</dt>
                {isAllQuoted ? (
                  <dd className="font-bold text-on-surface">
                    {formatINR(quotedSum((q) => q.deliveryPaise))}
                  </dd>
                ) : (
                  <dd className="text-right text-on-surface-variant">Added when you place the order</dd>
                )}
              </div>
              <div className="flex justify-between pt-3 mt-1 border-t border-outline-variant">
                <dt className="font-black text-on-surface">
                  {isAllQuoted ? 'Total' : 'Total before delivery'}
                </dt>
                <dd
                  data-testid="order-total"
                  className="font-black text-lg text-on-surface"
                >
                  {formatINR(isAllQuoted ? quotedSum((q) => q.totalPaise) : totals.totalPaise)}
                </dd>
              </div>
            </dl>

            {totals.groups.length > 1 && (
              <div className="mt-4 border-t border-outline-variant pt-4" data-testid="order-split">
                <p className="text-xs font-bold text-on-surface">
                  {totals.groups.length} orders, one per seller{isAllQuoted ? '' : ', before delivery'}
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-on-surface-variant">
                  {totals.groups.map((group, index) => (
                    <li key={group.sellerKey} className="flex justify-between gap-3">
                      <span className="truncate">{group.sellerName}</span>
                      <span className="font-bold text-on-surface">
                        {formatINR(isAllQuoted ? quoted[index]!.totalPaise : group.totalPaise)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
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

            {placedSoFar.length > 0 && (
              <div
                data-testid="placed-so-far"
                className="mt-4 text-xs text-on-surface bg-surface-container-low border border-outline-variant rounded-xl p-3 space-y-2"
              >
                <h3 className="font-bold">Placed so far</h3>
                <ul className="space-y-1">
                  {placedSoFar.map((order) => (
                    <li key={order.orderCode}>
                      <span className="font-mono font-bold">{order.orderCode}</span> ·{' '}
                      {order.sellerName}
                    </li>
                  ))}
                </ul>
                <p className="text-on-surface-variant leading-relaxed">
                  These are placed and waiting for payment. You&rsquo;ll pay for them with the rest,
                  or from{' '}
                  <Link to="/account/orders" className="font-bold text-primary underline underline-offset-2">
                    your orders
                  </Link>{' '}
                  (they&rsquo;re cancelled if not paid within {UNPAID_ORDER_DAYS} days).
                </p>
              </div>
            )}

            {(loadError || placeError) && (
              <p
                role="alert"
                data-testid="checkout-error"
                className="mt-4 text-xs font-bold text-error bg-error-container/40 border border-error/30 rounded-xl p-3"
              >
                {placeError || loadError}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isPlacing || catalogue === null || totals.lines.length === 0 || isRefused}
              isLoading={isPlacing}
              className="w-full mt-5"
            >
              {catalogue === null ? 'Loading prices…' : 'Place order'}
            </Button>

            {/* Final wording waits on decision C2 (cash on delivery). Until then
                it promises no payment window, which only opens when online payment
                is switched on, and states the 3-day cancel the server enforces. */}
            <p className="text-xs text-on-surface-variant mt-3 leading-relaxed">
              Nothing is charged until you pay. An order not paid within 3 days is cancelled; you
              can pay for it or cancel it from your orders.
            </p>
          </Card>
        </aside>
      </form>
    </div>
  );
}

/** One seller's delivery, as far as checkout knows it. A refusal is shown under the group. */
function GroupDelivery({ quote }: { quote: DeliveryQuote | undefined }) {
  const text =
    quote === undefined
      ? 'Delivery added when you place the order'
      : quote.kind === 'loading'
        ? 'Working out delivery…'
        : quote.kind === 'signed_out'
          ? 'Sign in to see delivery'
          : quote.kind === 'failed'
            ? 'Couldn’t work out delivery. It will be shown before you pay.'
            : quote.kind === 'quoted'
              ? // ₹0 is the server's answer, shown as it is: never "Free".
                `Delivery ${formatINR(quote.quote.deliveryPaise)}`
              : 'Delivery not available';
  return (
    <p className="text-xs text-on-surface-variant" aria-live="polite">
      {text}
    </p>
  );
}

// Route module: the framework renders the default export for this path.
export default CheckoutPage;
