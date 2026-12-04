import { and, eq, inArray, not, or, sql } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { orderItems, orders } from './orders.schema.js';

/** Placed but neither delivered nor cancelled. */
const OPEN = ['placed', 'confirmed', 'dispatched'] as const;

/**
 * An online checkout nobody paid for. Orders cannot be cancelled, so a basket
 * walked away from stays `placed` for ever; it holds no stock and nobody will
 * deliver it, so it must not block a deletion. Cash on delivery has no gateway
 * order, which is what tells the two apart.
 */
const abandonedOnline = sql`(${orders.razorpayOrderId} is not null and ${orders.paymentStatus} in ('unpaid', 'pending', 'failed'))`;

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
    .where(
      and(
        inArray(orders.status, [...OPEN]),
        not(abandonedOnline),
        or(eq(orders.userId, userId), sellsOnIt),
      ),
    );

  return row?.open ?? 0;
}
