import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sellers } from '../identity/identity.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import type { OrderAudience } from '../notifications/order-messages.js';
import { orderAudience } from '../orders/orders.repository.js';
import { orders } from '../orders/orders.schema.js';

const DELIVERY_VIEW = {
  orderCode: orders.orderCode,
  status: orders.status,
  sellerName: sellers.businessName,
  deliveryName: orders.deliveryName,
  deliveryPhone: orders.deliveryPhone,
  deliveryAddress: orders.deliveryAddress,
  deliveryPincode: orders.deliveryPincode,
  deliverySlot: orders.deliverySlot,
  totalPaise: orders.totalPaise,
  driverId: orders.driverId,
  dispatchedAt: orders.dispatchedAt,
  deliveredAt: orders.deliveredAt,
};

export class DeliveryRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * What a driver can act on: work nobody has taken, plus his own.
   *
   * Only paid orders. An unpaid one is not a job — the customer has not
   * committed to it, and driving to a seller for goods nobody has bought is
   * how a delivery team wastes a morning.
   */
  async listForDriver(driverId: string) {
    return this.database
      .select(DELIVERY_VIEW)
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(
        and(
          eq(orders.paymentStatus, 'paid'),
          or(isNull(orders.driverId), eq(orders.driverId, driverId)),
          or(eq(orders.status, 'confirmed'), eq(orders.status, 'dispatched')),
        ),
      )
      .orderBy(asc(orders.paidAt));
  }

  async findForDriver(orderCode: string) {
    const [row] = await this.database
      .select({
        ...DELIVERY_VIEW,
        deliveryCode: orders.deliveryCode,
        paymentStatus: orders.paymentStatus,
      })
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(eq(orders.orderCode, orderCode));

    return row ?? null;
  }

  /**
   * Takes the job and marks it collected, in one step.
   *
   * The `where` is the guard, not a check the caller made first: a second
   * driver reaching for the same order finds nothing to update, because the
   * row no longer matches. Two drivers arriving at one seller is a wasted
   * journey that no amount of checking-then-writing prevents.
   */
  async dispatch(
    orderCode: string,
    driverId: string,
    deliveryCode: string,
    /** Runs in this transaction once the job is really taken — never for a lost race. */
    alsoInTransaction?: (tx: Executor, audience: OrderAudience) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({
          driverId,
          deliveryCode,
          status: 'dispatched',
          dispatchedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(orders.orderCode, orderCode),
            eq(orders.status, 'confirmed'),
            eq(orders.paymentStatus, 'paid'),
            isNull(orders.driverId),
          ),
        )
        // The order code only. The delivery code goes to the customer and
        // nobody else: it proves the customer was standing in front of the
        // driver, which it cannot if the driver already has it.
        .returning({ id: orders.id, orderCode: orders.orderCode });

      if (row === undefined) return null;
      if (alsoInTransaction) await alsoInTransaction(tx, await orderAudience(tx, row.id));

      return { orderCode: row.orderCode };
    });
  }

  /**
   * Records the handover, and starts the seller's payment clock.
   *
   * Scoped to the driver who took it, so one driver cannot close another's
   * job, and to `dispatched`, so an order cannot be delivered twice — the
   * second attempt matches nothing and the seller is never credited twice, nor
   * given a second, later release date.
   *
   * The release date is stamped here, in the same statement, from the hold
   * period in force at this moment. Working it out later would mean a seller's
   * money moving whenever somebody edited the setting.
   */
  async deliver(
    orderCode: string,
    driverId: string,
    confirmation: 'otp' | 'photo',
    holdDays: number,
    /** Runs in this transaction once delivery is really recorded — never twice. */
    alsoInTransaction?: (
      tx: Executor,
      audience: OrderAudience,
      delivered: { payoutReleaseAt: Date | null },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({
          status: 'delivered',
          deliveredAt: new Date(),
          deliveryConfirmation: confirmation,
          // Postgres computes it from its own clock, so a wrong clock on
          // whichever machine served the request cannot decide when a seller
          // gets paid.
          payoutReleaseAt: sql`now() + make_interval(days => ${holdDays})`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(orders.orderCode, orderCode),
            eq(orders.driverId, driverId),
            eq(orders.status, 'dispatched'),
          ),
        )
        .returning({
          id: orders.id,
          orderCode: orders.orderCode,
          deliveredAt: orders.deliveredAt,
          deliveryConfirmation: orders.deliveryConfirmation,
          payoutReleaseAt: orders.payoutReleaseAt,
        });

      if (row === undefined) return null;
      if (alsoInTransaction) {
        await alsoInTransaction(tx, await orderAudience(tx, row.id), {
          payoutReleaseAt: row.payoutReleaseAt,
        });
      }

      const { id: _id, ...delivered } = row;
      return delivered;
    });
  }
}
