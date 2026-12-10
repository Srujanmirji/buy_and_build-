import { and, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { orderItems, orders } from './orders.schema.js';

/**
 * Paid for and not yet delivered. An order becomes `confirmed` only when its
 * payment is recorded, and only a paid one is dispatched. One refunded in full
 * before refunds cancelled the order is still marked as moving, but is not
 * expected to.
 */
const paidOnItsWay = and(
  inArray(orders.status, ['confirmed', 'dispatched']),
  eq(orders.paymentStatus, 'paid'),
);

/**
 * Pay on delivery: placed with no Cashfree order, collected when it arrives.
 * Nothing can cancel one yet, so one nobody delivers would block for ever;
 * after 14 days it stops counting.
 *
 * ponytail: a fixed 14 days, a guess at the longest a real delivery takes.
 * Replace with the order's real state once orders can be cancelled.
 */
const PAY_ON_DELIVERY_DAYS = 14;
const payOnDeliveryPending = and(
  eq(orders.status, 'placed'),
  eq(orders.paymentStatus, 'unpaid'),
  isNull(orders.gatewayOrderId),
  gt(orders.placedAt, sql`now() - make_interval(days => ${PAY_ON_DELIVERY_DAYS})`),
);

// An online checkout nobody paid for counts neither way. A payment still
// pending can be recorded after the account is gone; that was so before too.

/**
 * How many orders are still on their way to or from this person: bought by
 * them, or carrying a line they sell. Deleting the account mid-delivery would
 * leave a driver with nobody to call and a seller with nobody to pay.
 *
 * Orders themselves are never erased: an order is a tax document, so it stays
 * with its delivery name and phone, as GST law requires.
 */
export async function countOpenOrders(
  db: Executor,
  userId: string,
  sellerId: string | null,
): Promise<number> {
  const sellsOnIt =
    sellerId === null
      ? undefined
      : or(
          eq(orders.sellerId, sellerId),
          sql`exists (select 1 from ${orderItems} where ${orderItems.orderId} = ${orders.id} and ${orderItems.sellerId} = ${sellerId})`,
        );

  const [row] = await db
    .select({ open: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(or(paidOnItsWay, payOnDeliveryPending), or(eq(orders.userId, userId), sellsOnIt)));

  return row?.open ?? 0;
}
