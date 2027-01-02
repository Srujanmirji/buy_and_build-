import type { MetaFunction } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { Link, Navigate } from 'react-router';
import { useIsOrderingKnown, useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { askOrderingAgain, useIsToldOrderingClosed } from '../../../shared/api/ordering.api';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { formatINR } from '@buybuild/utils/formatters';
import { removeFromCart, setQuantity, useCart } from '../../../shared/stores/cart.store';
import { useIsHydrated } from '../../../shared/hooks/use-is-hydrated';
import { ApiError, UnreadableResponseError } from '../../../shared/api/problem';
import { useSession } from '../../../shared/stores/session.store';
import {
  clearCheckoutAttempt,
  loadCheckoutAttempt,
  saveCheckoutAttempt,
  type CheckoutAttempt,
} from '../../../shared/stores/checkout-attempt.store';
import {
  fetchCataloguePage,
  fetchMyOrders,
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

/** The head admin closed ordering while the buyer was at checkout. */
const isOrderingClosed = (error: unknown) =>
  error instanceof ApiError && error.code === 'ORDERING_CLOSED';

/**
 * No answer we can trust: the connection dropped, the server or a proxy in
 * front of it failed, or the reply couldn't be read. The order may have been
 * placed, so the same key must be sent again, never a new one.
 *
 * Ordering being closed is a 503 too, but a clear answer: nothing was placed,
 * and pressing Place order again cannot help.
 */
const isUnanswered = (error: unknown) =>
  isConnectionLost(error) ||
  error instanceof UnreadableResponseError ||
  (error instanceof ApiError && error.status >= 500 && !isOrderingClosed(error));

/** A copy of `record` without `key`. */
const without = <T,>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

/** A retry got back an order from an earlier try that has since been cancelled. */
class ReplayedCancelledError extends Error {}

/**
 * A held seller's cart no longer matches what was sent: nothing is sent, so
 * neither a second order nor a silently dropped item can follow.
 */
class HeldCartChangedError extends Error {}

const sameItems = (
  a: readonly { offerId: string; quantity: number }[],
  b: readonly { offerId: string; quantity: number }[],
) => {
  const key = (items: readonly { offerId: string; quantity: number }[]) =>
    items
      .map((item) => `${item.offerId}:${item.quantity}`)
      .sort()
      .join(',');
  return key(a) === key(b);
};

/** Where an order is going, as the server stored it. */
interface Delivery {
  deliveryName: string;
  deliveryPhone: string;
  deliveryPincode: string;
  deliveryAddress: string;
  deliverySlot: string;
}
const deliveryOf = (order: Delivery): Delivery => ({
  deliveryName: order.deliveryName,
  deliveryPhone: order.deliveryPhone,
  deliveryPincode: order.deliveryPincode,
  deliveryAddress: order.deliveryAddress,
  deliverySlot: order.deliverySlot,
});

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
function LineQuantity({
  id,
  line,
  isLocked,
  describedBy,
}: {
  id: string;
  line: PricedLine;
  isLocked: boolean;
  describedBy?: string;
}) {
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
      readOnly={isLocked}
      aria-describedby={describedBy}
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
      className="min-h-11 w-20 px-3 py-2 rounded-lg border border-outline-variant text-sm font-bold text-center bg-surface-container-lowest"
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
  const [prices, setPrices] = useState<Sku[] | null>(null);
  // Only the offers in the basket are priced: the whole catalogue used to come
  // down to price three lines. A key, not the array, so a quantity change does
  // not refetch.
  const offerKey = [...new Set(cart.map((item) => item.sku.offerId))].sort().join(',');
  // Null until the prices arrive. An empty cart has none to wait for.
  const catalogue = offerKey === '' ? [] : prices;
  const [loadError, setLoadError] = useState('');
  // Apart from loadError: placing removes items from the cart, which refetches
  // prices, and that refetch clears loadError. A message about which orders
  // went through must survive it.
  const [placeError, setPlaceError] = useState('');
  // Until then nothing is priced, and no item is called unavailable.
  const totals = priceCart(catalogue === null ? [] : cart, catalogue ?? []);
  const figure = (paise: number) => (catalogue === null ? '—' : formatINR(paise));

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
  // What this tab has sent, kept in session storage so a reload can't turn a
  // retry into a second order: one key per seller, saved before the request
  // goes. Keys, items and order codes only; never the delivery details.
  const userId = useSession()?.user.id ?? '';
  const attempt = useRef<CheckoutAttempt | null>(null);
  if (attempt.current === null) attempt.current = loadCheckoutAttempt(userId);
  const [placedSoFar, setPlacedSoFar] = useState<PlacedOrder[]>(() => attempt.current?.placed ?? []);
  // Sellers whose order was sent and not answered: they hold the page.
  const [heldSellers, setHeldSellers] = useState<string[]>(() => Object.keys(attempt.current?.pending ?? {}));
  const [isStartingOver, setIsStartingOver] = useState(false);
  // Someone else signed in while the page was open: their own attempt, not
  // the last person's, so one buyer's keys never travel to another.
  useEffect(() => {
    const owner = attempt.current?.userId ?? '';
    if (owner === '' || owner === userId) return;
    attempt.current = loadCheckoutAttempt(userId);
    setPlacedSoFar(attempt.current.placed);
    setHeldSellers(Object.keys(attempt.current.pending));
  }, [userId]);
  // Each step of Start over takes focus, and Keep it gives it back, so a
  // keyboard or screen reader user isn't left on a button that went away.
  const startOverRef = useRef<HTMLDivElement>(null);
  const isReturningToStartOver = useRef(false);
  useEffect(() => {
    if (isStartingOver || isReturningToStartOver.current) {
      isReturningToStartOver.current = false;
      startOverRef.current?.querySelector('button')?.focus();
    }
  }, [isStartingOver]);
  // An unanswered request in this visit locks the delivery details as they
  // were sent. After a reload they are gone (they are never stored), so the
  // buyer types them again; the held seller's key still can't place it twice.
  const [isHeldThisVisit, setIsHeldThisVisit] = useState(false);
  // The last press found ordering closed: nothing more can be placed or paid for.
  const [hasClosed, setHasClosed] = useState(false);
  // The server's copy of where each placed order is going, by order code.
  const [deliveries, setDeliveries] = useState<Record<string, Delivery>>({});
  // Once anything is placed, every order from this checkout goes to the same
  // address: the confirmation shows one, and a placed order can't be changed here.
  // Held too while a seller's order went unanswered: changing anything before
  // we hear back is how a retry becomes a second order.
  const isHeld = heldSellers.length > 0;
  const isDeliveryLocked = placedSoFar.length > 0 || (isHeld && isHeldThisVisit);
  // Also while placing: each seller's request is sent in turn, and an edit
  // mid-way would send the rest somewhere else.
  const isDeliveryFrozen = isDeliveryLocked || isPlacing;
  const lockNoteId = 'delivery-locked-note';
  const holdNoteId = 'checkout-held-note';
  const placeOrderId = 'place-order';
  const lockedBy = placedSoFar.length > 0 ? lockNoteId : isDeliveryLocked ? holdNoteId : undefined;
  const placedOnlyRef = useRef<HTMLHeadingElement>(null);
  // By order code. 'checking': Cashfree said the payment went through but we
  // could not confirm it yet. The webhook records it regardless, so the buyer
  // is never told that nothing was taken.
  const [payments, setPayments] = useState<Record<string, PaymentState>>({});
  // The 24 hours run from the attempt's start, not from its last change.
  const saveAttempt = (next: CheckoutAttempt) => {
    const previous = attempt.current;
    const isFresh =
      !previous || (Object.keys(previous.pending).length === 0 && previous.placed.length === 0);
    // Saved under whoever is signed in now: a page opened signed out and
    // signed into since keeps its keys for that buyer.
    attempt.current = { ...next, userId, savedAt: isFresh ? Date.now() : previous.savedAt };
    saveCheckoutAttempt(attempt.current);
  };
  const [isPaying, setIsPaying] = useState(false);

  const quotes = useDeliveryQuotes(totals.groups, pincode);
  const quoted = quotes.flatMap((quote) => (quote?.kind === 'quoted' ? [quote.quote] : []));
  // Until every seller is quoted, the summary keeps saying delivery is added later.
  const isAllQuoted = totals.groups.length > 0 && quoted.length === totals.groups.length;
  const quotedSum = (pick: (quote: OrderQuote) => number) =>
    quoted.reduce((sum, quote) => sum + pick(quote), 0);
  // A refusal is the answer placing would get, so there is no point offering it.
  // Not for a held seller: its retry is answered by its key, whatever pricing
  // says now, and it may be the order that took the stock.
  const isRefused = quotes.some(
    (quote, index) =>
      quote?.kind === 'refused' && !heldSellers.includes(totals.groups[index]?.sellerKey ?? ''),
  );

  const place = useSelectedPlace();

  useEffect(() => {
    document.title = 'Checkout — Buy N Build';
  }, []);

  // After a reload with an order already placed, the rest must go to the same
  // address. It isn't kept in the browser, so it is read back from the
  // server's copy of that order, and the fields stay locked.
  const [restoreTry, setRestoreTry] = useState(0);
  const [restore, setRestore] = useState<'none' | 'loading' | 'failed' | 'done'>(() =>
    (attempt.current?.placed.length ?? 0) > 0 ? 'loading' : 'none',
  );
  useEffect(() => {
    const restored = attempt.current?.placed ?? [];
    if (restored.length === 0) return;
    let isCurrent = true;
    fetchMyOrders()
      .then((orders) => {
        const ours = orders.filter((order) =>
          restored.some((placed) => placed.orderCode === order.orderCode),
        );
        const first = ours[0];
        if (!isCurrent) return;
        if (!first) {
          setRestore('failed');
          return;
        }
        setFullName(first.deliveryName);
        setPhone(first.deliveryPhone);
        setPincode(first.deliveryPincode);
        setAddress(first.deliveryAddress);
        setSlot(first.deliverySlot);
        setDeliveries(Object.fromEntries(ours.map((order) => [order.orderCode, deliveryOf(order)])));
        setRestore('done');
      })
      .catch(() => {
        // The fields stay locked and empty without it: say so, and offer again.
        if (isCurrent) setRestore('failed');
      });
    return () => {
      isCurrent = false;
    };
  }, [restoreTry]);

  // The buyer removed what failed and the form went away under them: move
  // focus to what is left to say, so it is read out and they are not lost.
  const isPlacedOnly =
    isHydrated && cart.length === 0 && placedSoFar.length > 0 && heldSellers.length === 0;
  useEffect(() => {
    if (!isPlacedOnly) return;
    // Nothing is left to check out: this attempt is over, so a later visit
    // doesn't bring these orders back as "placed so far".
    clearCheckoutAttempt();
    attempt.current = loadCheckoutAttempt(userId);
    placedOnlyRef.current?.focus();
  }, [isPlacedOnly, userId]);

  useEffect(() => {
    if (offerKey === '') {
      // The server's copy of the page has an empty cart; the browser's may not be.
      setPrices(null);
      return;
    }
    let isCurrent = true;
    fetchCataloguePage({ pincode: place.pincode, offerIds: offerKey.split(',') })
      .then((page) => {
        if (!isCurrent) return;
        setPrices(page.items);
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
    setHasClosed(false);
    const placed: PlacedOrder[] = [...placedSoFar];
    // Orders a retry got back already paid: not offered for payment again.
    const alreadyPaid = new Set<string>();
    let failedAt = -1;
    // What this press sends, in order, so a failure names the right sellers.
    let sendOrder: { sellerKey: string; sellerName: string }[] = [];
    // The seller whose key this press created, if any: only its key may be
    // released by a refusal. A held key is kept whatever the retry hears
    // (a rate limit, an expired session), since that says nothing about
    // whether the first try placed it.
    let mintedFor: string | null = null;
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
      // A held seller is checked against the cart itself, not the orderable
      // lines: an item that has since become unavailable is still in the cart
      // and still in the first try, and its key must still be sent.
      const heldInCart = (
        held: { items: readonly { offerId: string }[] },
        lines: readonly { offerId: string }[],
      ) => {
        const offers = new Set([...held.items, ...lines].map((item) => item.offerId));
        return cart
          .filter((item) => offers.has(item.sku.offerId))
          .map((item) => ({ offerId: item.sku.offerId, quantity: item.quantity }));
      };
      // Held sellers go first: a refusal stops the rest, and theirs may be placed already.
      const isHeldKey = (sellerKey: string) => attempt.current?.pending[sellerKey] !== undefined;
      const sends = [
        ...totals.groups.map((group) => ({
          sellerKey: group.sellerKey,
          sellerName: group.sellerName,
          lines: group.lines.map((line) => ({ offerId: line.offerId, quantity: line.quantity })),
          label: listOf(group.lines.map((line) => `${line.name} × ${line.quantity}`)),
        })),
        ...Object.entries(attempt.current?.pending ?? {})
          .filter(([sellerKey]) => !totals.groups.some((group) => group.sellerKey === sellerKey))
          .map(([sellerKey, held]) => ({ sellerKey, sellerName: held.sellerName, lines: [], label: held.label })),
      ].sort((a, b) => Number(isHeldKey(b.sellerKey)) - Number(isHeldKey(a.sellerKey)));
      sendOrder = sends;
      // Every held seller is checked before anything is sent: nothing goes
      // out while a held one can't be checked as it was first sent.
      for (const group of sends) {
        const held = attempt.current?.pending[group.sellerKey];
        if (!held) continue;
        const inCart = heldInCart(held, group.lines);
        if (inCart.length === 0) {
          throw new HeldCartChangedError(
            `We didn’t hear back about your order from ${held.sellerName}, and its items are no longer in your cart. Put them back (${held.label}) and press Place order to check it, or Start over.`,
          );
        }
        if (!sameItems(held.items, inCart)) {
          throw new HeldCartChangedError(
            `Your cart for ${group.sellerName} changed after a try we didn’t hear back about. To check that try safely, put it back as it was (${held.label}) and press Place order, or Start over.`,
          );
        }
      }
      for (const [index, group] of sends.entries()) {
        failedAt = index;
        const current = attempt.current ?? loadCheckoutAttempt(userId);
        // A seller sent before keeps its key and items, so a retry, even after
        // a reload, gets the order back if the first try reached the server.
        const held = current.pending[group.sellerKey];
        const items = held?.items ?? group.lines;
        const key = held?.key ?? crypto.randomUUID();
        if (!held) {
          mintedFor = group.sellerKey;
          // Saved before the request goes: a reload mid-request must still know it.
          saveAttempt({
            ...current,
            pending: {
              ...current.pending,
              [group.sellerKey]: {
                key,
                sellerName: group.sellerName,
                label: group.label,
                items,
              },
            },
          });
        }
        const order = await placeOrder({ items, ...delivery }, key);
        const stillPending = without(attempt.current?.pending ?? {}, group.sellerKey);
        if (order.status === 'cancelled') {
          // A retry got back an order from the first try, cancelled since.
          // The key is spent: the next press orders these items afresh.
          saveAttempt({ ...(attempt.current ?? current), pending: stillPending });
          setHeldSellers(Object.keys(stillPending));
          throw new ReplayedCancelledError(
            `${order.orderCode}, from your first try, was cancelled (it wasn’t paid within ${UNPAID_ORDER_DAYS} days). Place order again to order these items afresh.`,
          );
        }
        if (order.paymentStatus === 'paid') {
          // Paid already, from your orders or another tab: nothing to ask for.
          alreadyPaid.add(order.orderCode);
          setPayments((now) => ({ ...now, [order.orderCode]: 'paid' }));
        }
        setDeliveries((now) => ({ ...now, [order.orderCode]: deliveryOf(order) }));

        placed.push({ orderCode: order.orderCode, sellerName: group.sellerName });
        saveAttempt({ ...(attempt.current ?? current), pending: stillPending, placed: [...placed] });
        // Removed only once the server confirms this seller's order. Clearing
        // first would lose the basket on a failed request and leave nothing to
        // retry with, and a later seller failing must not lose this one's items
        // from the order history or double-order them on a retry.
        for (const item of [...items, ...group.lines]) removeFromCart(item);
      }

      clearCheckoutAttempt();
      attempt.current = loadCheckoutAttempt(userId);
      setHeldSellers([]);
      setPlacedOrders(placed);
      /**
       * The orders exist either way; paying is a separate step.
       *
       * Placing and paying are deliberately not one action. If they were, a
       * customer who abandoned the payment window would lose orders the server
       * had already priced and stored.
       */
      await payOrders(placed.filter((order) => !alreadyPaid.has(order.orderCode)));
    } catch (error) {
      const failedKey = sendOrder[failedAt]?.sellerKey;
      if (failedKey && failedKey === mintedFor && !isUnanswered(error) && !(error instanceof ReplayedCancelledError)) {
        // A plain refusal: nothing was placed, so its key holds nothing back.
        if (attempt.current) saveAttempt({ ...attempt.current, pending: without(attempt.current.pending, failedKey) });
      }
      setHeldSellers(Object.keys(attempt.current?.pending ?? {}));
      if (isUnanswered(error)) setIsHeldThisVisit(true);
      setHasClosed(isOrderingClosed(error));
      const reason = isUnanswered(error)
        ? isConnectionLost(error)
          ? 'Your connection dropped before we heard back. Press Place order again — you will not get a second order.'
          : 'We didn’t get a clear answer. Press Place order again — you will not get a second order.'
        : error instanceof Error
          ? error.message
          : 'Could not place your order.';
      setPlacedSoFar(placed);
      if (error instanceof ReplayedCancelledError || error instanceof HeldCartChangedError) {
        setPlaceError(
          (placed.length > 0
            ? `${listOf(placed.map((order) => `${order.orderCode} (${order.sellerName})`))} ${placed.length === 1 ? 'is' : 'are'} placed. `
            : '') + error.message,
        );
        return;
      }
      if (placed.length === 0) {
        setPlaceError(reason);
      } else {
        // Some orders went through: they are listed above, as placed. Say who
        // failed, and who was never tried, so nobody orders anything twice.
        const failed = sendOrder[failedAt]?.sellerName ?? 'one seller';
        const untried = sendOrder.slice(failedAt + 1).map((group) => group.sellerName);
        const done = listOf(placed.map((order) => `${order.orderCode} (${order.sellerName})`));
        setPlaceError(
          `${done} ${placed.length === 1 ? 'is' : 'are'} placed. ` +
            (isUnanswered(error)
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
          // The next is still asked: it may be paid or cancelled already, and says so.
          if (isOrderingClosed(error)) setHasClosed(true);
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
  // One seller's order may be paid already, from the buyer's orders, before another's is placed.
  const unpaidSoFar = placedSoFar.filter((order) => paymentOf(order.orderCode) !== 'paid').length;
  const isSomePaidSoFar = unpaidSoFar < placedSoFar.length;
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

          {/* Where the server says each order is going: after a retry, an order
              placed on the first try keeps the address it was placed with. */}
          {(() => {
            const cards = placedOrders.flatMap((order, index) => {
              const to = deliveries[order.orderCode] ?? {
                deliveryName: fullName,
                deliveryPhone: phone,
                deliveryPincode: pincode,
                deliveryAddress: address,
                deliverySlot: slot,
              };
              const previous =
                index > 0 ? deliveries[placedOrders[index - 1]?.orderCode ?? ''] : undefined;
              const isSameAsBefore =
                index > 0 && (previous === undefined || JSON.stringify(previous) === JSON.stringify(to));
              return isSameAsBefore ? [] : [{ order, to }];
            });
            // Several addresses: each card names its order, the first included.
            return cards.map(({ order, to }) => (
              <Card key={order.orderCode} padding="none" className="p-5 mt-6 text-left">
                <p className="text-xs font-bold text-on-surface">
                  Delivering to{cards.length > 1 ? ` (${order.orderCode})` : ''}
                </p>
                <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
                  {to.deliveryName}
                  <br />
                  {to.deliveryAddress}, {to.deliveryPincode}
                  <br />
                  {to.deliveryPhone}
                </p>
                <p className="text-xs font-bold text-on-surface mt-4">Slot</p>
                <p className="text-sm text-on-surface-variant mt-1">{to.deliverySlot}</p>
              </Card>
            ));
          })()}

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
          ) : hasClosed ? (
            <p
              data-testid="order-payment-closed"
              className="text-xs text-on-surface-variant mt-6 leading-relaxed"
            >
              {placedOrders.some((order) => paymentOf(order.orderCode) === 'paid')
                ? 'Payment received for the orders marked paid. '
                : 'No payment has been taken. '}
              Online ordering has just closed, so you can&rsquo;t pay for{' '}
              {placedOrders.length > 1 ? 'the unpaid orders' : 'this order'} for now. You can cancel{' '}
              {placedOrders.length > 1 ? 'them' : 'it'} from{' '}
              <Link to="/account/orders" className="font-bold text-primary underline underline-offset-2">
                your orders
              </Link>
              . An order not paid within 3 days is cancelled.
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

  if (cart.length === 0 && placedSoFar.length > 0 && heldSellers.length === 0) {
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
            {unpaidSoFar === 0
              ? 'Payment received.'
              : `${isSomePaidSoFar ? 'Those not paid yet' : 'They'} ${
                  hasClosed
                    ? 'can’t be paid for while online ordering is closed'
                    : 'are waiting for payment'
                }, and are cancelled if not paid within ${UNPAID_ORDER_DAYS} days.`}
          </p>
          <Link
            to="/account/orders"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {hasClosed || unpaidSoFar === 0 ? 'See your orders' : 'Pay for your orders'}
          </Link>
        </div>
      </div>
    );
  }

  // A held seller keeps the page open even with an empty cart: its key must
  // not be dropped, and the hold note says what to put back.
  if (cart.length === 0 && heldSellers.length === 0) {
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
            {restore === 'failed' && (
              <div
                role="alert"
                className="mt-2 text-xs font-bold text-error bg-error-container/40 border border-error/30 rounded-xl p-3 space-y-2"
              >
                <p>
                  We couldn’t load the delivery details of the orders already placed, which the rest
                  must go to.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRestore('loading');
                    setRestoreTry((count) => count + 1);
                  }}
                >
                  Load delivery details again
                </Button>
              </div>
            )}
            {placedSoFar.length > 0 && (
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
                  aria-describedby={lockedBy}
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
                  aria-describedby={lockedBy}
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
                  aria-describedby={lockedBy}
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
                  aria-describedby={lockedBy}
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
                  aria-describedby={lockedBy}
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
                    items from each seller are sent separately, so they can arrive on different days.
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
                          {quote.message}{' '}
                          {heldSellers.includes(group.sellerKey)
                            ? 'Press Place order first to check the try we didn’t hear back about.'
                            : 'Remove these items or change the pincode.'}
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
                                  <LineQuantity
                                    id={quantityId}
                                    line={line}
                                    isLocked={isPlacing || heldSellers.includes(group.sellerKey)}
                                    describedBy={
                                      heldSellers.includes(group.sellerKey) ? holdNoteId : undefined
                                    }
                                  />
                                  <span className="text-xs text-on-surface-variant">
                                    {line.unit}
                                  </span>
                                </div>

                                <p className="font-black text-sm text-on-surface w-24 text-right">
                                  {formatINR(line.subtotalPaise)}
                                </p>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isPlacing || heldSellers.includes(group.sellerKey)) return;
                                    removeFromCart(line);
                                  }}
                                  aria-disabled={isPlacing || heldSellers.includes(group.sellerKey)}
                                  aria-describedby={
                                    heldSellers.includes(group.sellerKey) ? holdNoteId : undefined
                                  }
                                  aria-label={`Remove ${line.name}`}
                                  className="min-h-11 min-w-11 text-xs font-bold text-error hover:underline aria-disabled:opacity-50 aria-disabled:no-underline aria-disabled:cursor-not-allowed"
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
                  {figure(isAllQuoted ? quotedSum((q) => q.subtotalPaise) : totals.subtotalPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">GST</dt>
                <dd className="font-bold text-on-surface">
                  {figure(isAllQuoted ? quotedSum((q) => q.gstPaise) : totals.gstPaise)}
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
                  {figure(isAllQuoted ? quotedSum((q) => q.totalPaise) : totals.totalPaise)}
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

            {isHeld && !isPlacing && (
              <div
                id={holdNoteId}
                role="status"
                className="mt-4 text-xs text-on-surface bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2"
              >
                {hasClosed ? (
                  <p className="font-bold">
                    We didn’t hear back about this order, and online ordering has closed since. Look in{' '}
                    <Link to="/account/orders" className="text-primary underline underline-offset-2">
                      your orders
                    </Link>{' '}
                    to see if it was placed.
                  </p>
                ) : (
                  <p className="font-bold">
                    We didn’t hear back about this order, so it may already be placed. Press Place order
                    to check — you won’t get two.{' '}
                    {isHeldThisVisit
                      ? 'Changes are locked until we hear back.'
                      : 'This seller’s items are locked until we hear back; the delivery details you enter now are used only if the first try didn’t reach us.'}
                  </p>
                )}
                {/* Said up front: with these items gone, Place order can't check it. */}
                {!hasClosed && catalogue !== null &&
                  Object.entries(attempt.current?.pending ?? {})
                    .filter(([sellerKey]) => !totals.groups.some((group) => group.sellerKey === sellerKey))
                    .map(([sellerKey, held]) => (
                      <p key={sellerKey}>
                        Your order from {held.sellerName} is no longer in your cart. Put it back (
                        {held.label}) and press Place order to check it, or Start over.
                      </p>
                    ))}
                {isStartingOver ? (
                  <div ref={startOverRef} className="space-y-2">
                    <p>
                      If the first try reached us, this could place a second order. Check{' '}
                      <Link to="/account/orders" className="font-bold text-primary underline underline-offset-2">
                        your orders
                      </Link>{' '}
                      first.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (attempt.current) saveAttempt({ ...attempt.current, pending: {} });
                          setHeldSellers([]);
                          setIsStartingOver(false);
                          setPlaceError('');
                          // The note goes away: keep the reader on the next step.
                          document.getElementById(placeOrderId)?.focus();
                        }}
                      >
                        Start over anyway
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          isReturningToStartOver.current = true;
                          setIsStartingOver(false);
                        }}
                      >
                        Keep it
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div ref={startOverRef}>
                    <Button variant="outline" size="sm" onClick={() => setIsStartingOver(true)}>
                      Start over
                    </Button>
                  </div>
                )}
              </div>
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
                      {paymentOf(order.orderCode) === 'paid' && ' · Paid'}
                    </li>
                  ))}
                </ul>
                {unpaidSoFar > 0 && (
                  <p className="text-on-surface-variant leading-relaxed">
                    {isSomePaidSoFar ? 'Those not paid yet' : 'These'}{' '}
                    {hasClosed
                      ? 'are placed, but can’t be paid for while online ordering is closed. See or cancel them in'
                      : 'are placed and waiting for payment. You’ll pay for them with the rest, or from'}{' '}
                    <Link to="/account/orders" className="font-bold text-primary underline underline-offset-2">
                      your orders
                    </Link>{' '}
                    (they&rsquo;re cancelled if not paid within {UNPAID_ORDER_DAYS} days).
                  </p>
                )}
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
              id={placeOrderId}
              type="submit"
              variant="primary"
              size="lg"
              disabled={
                isPlacing ||
                catalogue === null ||
                // A held seller can be checked by its key even if nothing is orderable now.
                (totals.lines.length === 0 && heldSellers.length === 0) ||
                isRefused
              }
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
              can {hasClosed ? 'cancel it' : 'pay for it or cancel it'} from your orders.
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

/**
 * While ordering is off, /checkout goes back to the materials: a basket saved
 * before the switch must not be able to place an order nobody will deliver.
 * Admins get through, to make the first real payment before launch.
 *
 * A setting that could not be read keeps the checkout shut too, but says so:
 * nobody told us it is closed.
 */
function CheckoutRoute() {
  const isOrdering = useMaterialsOrdering();
  const isKnown = useIsOrderingKnown();
  const isToldClosed = useIsToldOrderingClosed();
  if (isOrdering) return <CheckoutPage />;
  if (isToldClosed) return <Navigate to="/materials" replace />;
  if (isKnown) return <ErrorState kind="server_unreachable" onRetry={askOrderingAgain} />;
  return (
    <div className="bg-surface min-h-screen px-4 py-8 sm:px-6 lg:px-8" role="status" aria-label="Loading checkout">
      <Skeleton variant="rectangular" className="mx-auto h-32 max-w-container-max rounded-2xl" />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default CheckoutRoute;
