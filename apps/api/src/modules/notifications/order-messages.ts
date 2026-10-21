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

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    paise / 100,
  );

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
