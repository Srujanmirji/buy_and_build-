import { and, eq, inArray, or, sql } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { materialEnquiries, orderItems, orders } from './orders.schema.js';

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
 * Waiting for payment, online or on delivery, however old. Deleting would let
 * a payment land for an order nobody can be reached about. The buyer can
 * cancel one from their orders, and the daily expiry cancels it after 3 days
 * (orders.service.ts), so neither side waits long.
 */
const awaitingPayment = and(
  eq(orders.status, 'placed'),
  inArray(orders.paymentStatus, ['unpaid', 'pending']),
);

/**
 * How many orders are still on their way to or from this person: bought by
 * them, or carrying a line they sell. Deleting the account mid-delivery would
 * leave a driver with nobody to call and a seller with nobody to pay.
 *
 * The orders stay once the account is gone: an order is a tax document. See
 * eraseOrdersAccount for what leaves them.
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
    .where(and(or(paidOnItsWay, awaitingPayment), or(eq(orders.userId, userId), sellsOnIt)));

  return row?.open ?? 0;
}

/**
 * Orders' part of deleting an account, run inside identity's transaction.
 *
 * The orders they bought keep what the invoice needs (totals, GST, payment id,
 * pincode and, until a lawyer says otherwise, the address, decision C12) and
 * lose the buyer's name and phone. Orders they only sold are left alone: the
 * person on those is the buyer. countOpenOrders has already refused anything
 * still moving, so no driver is left calling an empty number. The enquiries
 * they sent sellers are deleted: a seller's list reads the buyer's name and
 * number from the account, and a lead with no one behind it is of no use.
 * Safe to run twice.
 */
export async function eraseOrdersAccount(tx: Executor, userId: string): Promise<void> {
  await tx
    .update(orders)
    .set({ deliveryName: 'Deleted account', deliveryPhone: '' })
    .where(eq(orders.userId, userId));
  await tx.delete(materialEnquiries).where(eq(materialEnquiries.userId, userId));
}
