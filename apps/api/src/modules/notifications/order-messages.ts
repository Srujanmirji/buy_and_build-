import type { NotificationInput } from './notifications.service.js';

/**
 * Who to tell about an order, read inside the transaction that changed it.
 * `sellerUserId` is null for the platform's own stock — there is no seller.
 */
export interface OrderAudience {
  orderCode: string;
  buyerUserId: string;
  sellerUserId: string | null;
  totalPaise: number;
  itemCount: number;
}

/**
 * ₹48,200, or ₹1,000.50 when there are paise: a refund told on a lock screen
 * must be the amount refunded, not one rounded to the nearest rupee.
 */
const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);

/** "8 Oct 2026", in India's time zone — the server's clock is not the reader's. */
const day = (date: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);

const orderLink = (code: string) => `/order/${code}`;

/*
 * The words, in one place, matching the table in docs/architecture/notifications.md.
 *
 * Every one is written for a lock screen read by whoever is holding the
 * phone: the order code and the amount, never an address, a phone number or
 * the delivery code. "Your delivery code is in the app" — the app is behind
 * sign-in; the lock screen is not.
 */

export function orderConfirmed(o: OrderAudience): NotificationInput {
  return {
    userId: o.buyerUserId,
    kind: 'order_confirmed',
    title: 'Order confirmed',
    body: `#${o.orderCode} · ${rupees(o.totalPaise)}. We will tell you when it is on the way.`,
    link: orderLink(o.orderCode),
    dedupeKey: `order:${o.orderCode}:confirmed`,
  };
}

export function orderReceived(o: OrderAudience): NotificationInput | null {
  if (o.sellerUserId === null) return null;
  return {
    userId: o.sellerUserId,
    kind: 'order_received',
    title: 'New order',
    body: `#${o.orderCode} · ${rupees(o.totalPaise)} · ${o.itemCount} ${o.itemCount === 1 ? 'item' : 'items'}.`,
    link: '/seller',
    dedupeKey: `order:${o.orderCode}:received`,
  };
}

export function orderDispatched(o: OrderAudience): NotificationInput {
  return {
    userId: o.buyerUserId,
    kind: 'order_dispatched',
    title: 'On the way',
    body: `#${o.orderCode} has left with your driver. Your delivery code is in the app.`,
    link: orderLink(o.orderCode),
    dedupeKey: `order:${o.orderCode}:dispatched`,
  };
}

/**
 * Tells the buyer how long they have to report a problem — the first time
 * anybody does. It is the hold period: the window before the seller is paid.
 */
export function orderDelivered(o: OrderAudience, holdDays: number): NotificationInput {
  const window =
    holdDays <= 0 ? 'Something wrong? Tell us today.' : `Something wrong? Tell us within ${holdDays} ${holdDays === 1 ? 'day' : 'days'}.`;
  return {
    userId: o.buyerUserId,
    kind: 'order_delivered',
    title: 'Delivered',
    body: `#${o.orderCode} was delivered. ${window}`,
    link: orderLink(o.orderCode),
    dedupeKey: `order:${o.orderCode}:delivered`,
  };
}

/**
 * Tells the seller when they are paid. Releasing is a comparison against
 * now(), not a write, so there is no later moment to send this — the date is
 * known here, at delivery, and said once.
 */
export function orderDeliveredToSeller(o: OrderAudience, releaseAt: Date | null): NotificationInput | null {
  if (o.sellerUserId === null) return null;
  return {
    userId: o.sellerUserId,
    kind: 'order_delivered_seller',
    title: 'Delivered',
    body:
      releaseAt === null
        ? `#${o.orderCode} was delivered.`
        : `#${o.orderCode} was delivered. Your payment is released on ${day(releaseAt)}.`,
    link: '/seller',
    dedupeKey: `order:${o.orderCode}:delivered_seller`,
  };
}

/**
 * Tells the buyer their unpaid order was cancelled by the daily expiry. Not
 * sent when buyers cancel it themselves: they just did, and the screen says so.
 */
export function orderCancelled(o: OrderAudience, unpaidDays: number): NotificationInput {
  return {
    userId: o.buyerUserId,
    kind: 'order_cancelled',
    title: 'Order cancelled',
    body: `#${o.orderCode} wasn't paid within ${unpaidDays} days, so we cancelled it. You weren't charged.`,
    link: orderLink(o.orderCode),
    dedupeKey: `order:${o.orderCode}:cancelled`,
  };
}

/**
 * A refund Cashfree has completed. `cancelsOrder` when it completed the total
 * on an order not yet delivered; a partial refund, or a full one on a
 * delivered order (a return), leaves the order as it was.
 */
export interface SettledRefund {
  refundId: string;
  amountPaise: number;
  cancelsOrder: boolean;
  /** The driver had already collected it, so there is nothing left to hold back. */
  wasDispatched: boolean;
}

/**
 * One per refund, when the money has actually gone back: Cashfree can still
 * refuse a refund after it is asked for, so nothing is said before. The
 * refund that cancels the order says so here rather than in a second message.
 */
export function orderRefunded(o: OrderAudience, refund: SettledRefund): NotificationInput {
  return {
    userId: o.buyerUserId,
    kind: 'order_refunded',
    title: refund.cancelsOrder ? 'Order cancelled and refunded' : 'Refund issued',
    body: `#${o.orderCode} · ${rupees(refund.amountPaise)} refunded. It can take a few working days to reach your account.`,
    link: orderLink(o.orderCode),
    dedupeKey: `refund:${refund.refundId}:succeeded`,
  };
}

/**
 * The seller's payout shrinks with every refund, and a cancelled order must
 * not be sent. The platform's own stock has no seller to tell.
 */
export function orderRefundedToSeller(o: OrderAudience, refund: SettledRefund): NotificationInput | null {
  if (o.sellerUserId === null) return null;
  return {
    userId: o.sellerUserId,
    kind: 'order_refunded_seller',
    title: refund.cancelsOrder ? 'Order cancelled' : `Refund on #${o.orderCode}`,
    body: refund.cancelsOrder
      ? `#${o.orderCode} was cancelled and the buyer refunded. ${
          refund.wasDispatched
            ? "It's already with the driver; we'll be in touch about getting it back."
            : "Don't send it."
        }`
      : `${rupees(refund.amountPaise)} of #${o.orderCode} refunded to the buyer. Your payout goes down to match.`,
    link: '/seller/orders',
    dedupeKey: `refund:${refund.refundId}:seller`,
  };
}

/** Why a payment was held, in the words the buyer is given. */
const HELD_BECAUSE: Record<'order_cancelled' | 'earlier_attempt' | 'amount_mismatch' | 'second_payment', (amount: string, code: string) => string> = {
  order_cancelled: (amount, code) => `We received ${amount} for #${code} after it was cancelled.`,
  earlier_attempt: (amount, code) => `We received ${amount} for #${code} on an earlier payment attempt.`,
  amount_mismatch: (amount, code) => `We received ${amount} for #${code}, which didn't match the order total.`,
  second_payment: (amount, code) => `We received a second payment of ${amount} for #${code}.`,
};

/**
 * Money that reached us but couldn't be applied to the order. Once, when it
 * is first held: until now this buyer was told nothing, or "You weren't
 * charged". The refund itself is told by `orderRefunded` when it is made.
 */
export function paymentUnapplied(
  o: Pick<OrderAudience, 'orderCode' | 'buyerUserId'>,
  held: { amountPaise: number; gatewayPaymentId: string; reason: keyof typeof HELD_BECAUSE },
): NotificationInput {
  return {
    userId: o.buyerUserId,
    kind: 'payment_unapplied',
    title: 'Payment to be refunded',
    body: `${HELD_BECAUSE[held.reason](rupees(held.amountPaise), o.orderCode)} We'll refund it to you.`,
    link: orderLink(o.orderCode),
    dedupeKey: `unapplied:${held.gatewayPaymentId}`,
  };
}
