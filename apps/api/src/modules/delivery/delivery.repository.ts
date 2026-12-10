import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sellers } from '../identity/identity.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import type { OrderAudience } from '../notifications/order-messages.js';
import { orderAudience } from '../orders/orders.repository.js';
import { orders } from '../orders/orders.schema.js';

/** What any driver may see of a job: where, when and how much — not who. */
const OPEN_JOB_VIEW = {
  orderCode: orders.orderCode,
  status: orders.status,
  sellerName: sellers.businessName,
  deliveryPincode: orders.deliveryPincode,
  deliverySlot: orders.deliverySlot,
  totalPaise: orders.totalPaise,
  driverId: orders.driverId,
  dispatchedAt: orders.dispatchedAt,
  deliveredAt: orders.deliveredAt,
};

const DELIVERY_VIEW = {
  ...OPEN_JOB_VIEW,
  deliveryName: orders.deliveryName,
  deliveryPhone: orders.deliveryPhone,
  deliveryAddress: orders.deliveryAddress,
};

/** Wrong delivery codes allowed before the code locks. */
const CODE_TRIES = 5;
const CODE_LOCK_MINUTES = 60;

/** Enough open work to choose from, without handing out the whole country's. */
const OPEN_JOBS_SHOWN = 100;

const PAID_AND_MOVING = and(
  eq(orders.paymentStatus, 'paid'),
  inArray(orders.status, ['confirmed', 'dispatched']),
);

export class DeliveryRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * What a driver can act on: his own jobs first, then work nobody has taken.
   *
   * Only paid orders. An unpaid one is not a job — the customer has not
   * committed to it, and driving to a seller for goods nobody has bought is
   * how a delivery team wastes a morning.
   *
   * The buyer's name, phone and address are for the driver carrying their
   * goods. Open work is read without them, so they never leave the database
   * for a driver who has not taken the job. Open work is capped; the driver's
   * own jobs are read separately, so the cap can never hide one.
   */
  async listForDriver(driverId: string) {
    const [own, open] = await Promise.all([
      this.database
        .select(DELIVERY_VIEW)
        .from(orders)
        .leftJoin(sellers, eq(sellers.id, orders.sellerId))
        .where(and(PAID_AND_MOVING, eq(orders.driverId, driverId)))
        .orderBy(asc(orders.paidAt)),
      this.database
        .select(OPEN_JOB_VIEW)
        .from(orders)
        .leftJoin(sellers, eq(sellers.id, orders.sellerId))
        .where(and(PAID_AND_MOVING, isNull(orders.driverId)))
        // ponytail: no index on this; fine while orders are few. Add a partial
        // index on paid_at where driver_id is null when the list gets slow.
        .orderBy(asc(orders.paidAt))
        .limit(OPEN_JOBS_SHOWN),
    ]);

    // Money as a number, like every other order response: a bigint cannot be
    // written as JSON, so the list failed as soon as it had a job in it.
    return [
      ...own.map((job) => ({ ...job, totalPaise: Number(job.totalPaise) })),
      ...open.map((job) => ({
        ...job,
        totalPaise: Number(job.totalPaise),
        deliveryName: null,
        deliveryPhone: null,
        deliveryAddress: null,
      })),
    ];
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
   * Checks a code against the order and counts it if it is wrong.
   *
   * The row is locked for the whole check, so tries on one order run one after
   * another: a burst of guesses sent at once is counted guess by guess, and the
   * sixth finds the lock the fifth set. Null when the order is not this
   * driver's dispatched job, which is not a guess and is not counted.
   */
  async tryDeliveryCode(
    orderCode: string,
    driverId: string,
    given: string,
  ): Promise<'right' | 'wrong' | 'locked' | null> {
    return this.database.transaction(async (tx) => {
      const [order] = await tx
        .select({
          deliveryCode: orders.deliveryCode,
          // Compared on the database clock, the one that set the lock, so a
          // worker whose clock runs fast cannot end it early.
          isLocked: sql<boolean>`coalesce(${orders.deliveryCodeLockedUntil} > now(), false)`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.orderCode, orderCode),
            eq(orders.driverId, driverId),
            eq(orders.status, 'dispatched'),
          ),
        )
        .for('update');

      if (order === undefined) return null;
      if (order.isLocked) return 'locked';

      const isRight = given === order.deliveryCode;
      await tx
        .update(orders)
        .set(
          isRight
            ? { deliveryCodeAttempts: 0, deliveryCodeLockedUntil: null }
            : {
                deliveryCodeAttempts: sql`${orders.deliveryCodeAttempts} + 1`,
                // Once five are used up, every further wrong code locks it again.
                deliveryCodeLockedUntil: sql`case when ${orders.deliveryCodeAttempts} + 1 >= ${CODE_TRIES}
                  then now() + make_interval(mins => ${CODE_LOCK_MINUTES}) end`,
              },
        )
        .where(eq(orders.orderCode, orderCode));

      return isRight ? 'right' : 'wrong';
    });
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
   * given a second, later release date. And to `paid`: an order refunded on
   * its way must not start a payout clock for money the buyer has back.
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
            eq(orders.paymentStatus, 'paid'),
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
