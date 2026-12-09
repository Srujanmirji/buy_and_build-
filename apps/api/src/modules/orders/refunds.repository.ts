import { and, asc, eq, lt, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { orders, refunds } from './orders.schema.js';

const RETURN_REFUND = {
  amountPaise: refunds.amountPaise,
  cfRefundId: refunds.cfRefundId,
  createdAt: refunds.createdAt,
  failureReason: refunds.failureReason,
  reason: refunds.reason,
  refundId: refunds.refundId,
  settledAt: refunds.settledAt,
  status: refunds.status,
};

export type RefundRow = {
  amountPaise: bigint;
  cfRefundId: string | null;
  createdAt: Date;
  failureReason: string | null;
  reason: string;
  refundId: string;
  settledAt: Date | null;
  status: 'pending' | 'succeeded' | 'failed';
};

/** Why a refund could not even be asked for. */
export type OpenRefusal = 'ID_REUSED' | 'NOT_FOUND' | 'NOT_REFUNDABLE' | 'OVER_REFUND';

export type OpenResult =
  | { ok: true; gatewayOrderId: string; refund: RefundRow }
  | { ok: false; refusal: OpenRefusal; refundablePaise?: number };

export class RefundsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Writes down a refund before Cashfree is asked for it.
   *
   * The order row is locked first and every refund not refused is added up
   * under that lock, so two refunds asked for at once cannot together give
   * back more than was paid. Writing it first means a refund Cashfree makes is
   * never one we have no record of, even if the answer is lost on the way back.
   *
   * The refund id comes from the client, once per refund. A retry with the
   * same id gets the refund it already opened back, never a second one; the
   * same id for another order or amount is refused.
   */
  async open(input: {
    amountPaise: number;
    orderCode: string;
    reason: string;
    refundId: string;
    requestedBy: string;
  }): Promise<OpenResult> {
    return this.database.transaction(async (tx) => {
      const [order] = await tx
        .select({
          gatewayOrderId: orders.gatewayOrderId,
          id: orders.id,
          paymentStatus: orders.paymentStatus,
          totalPaise: orders.totalPaise,
        })
        .from(orders)
        .where(eq(orders.orderCode, input.orderCode))
        .for('update');

      if (!order) return { ok: false, refusal: 'NOT_FOUND' };

      const [existing] = await tx
        .select({ ...RETURN_REFUND, orderId: refunds.orderId })
        .from(refunds)
        .where(eq(refunds.refundId, input.refundId));
      if (existing) {
        const { orderId, ...refund } = existing;
        if (orderId !== order.id || refund.amountPaise !== BigInt(input.amountPaise)) {
          return { ok: false, refusal: 'ID_REUSED' };
        }
        // gatewayOrderId is set on every order a refund was opened for.
        return { ok: true, gatewayOrderId: order.gatewayOrderId ?? '', refund };
      }

      // Only money Cashfree collected can go back through Cashfree. A
      // cash-on-delivery order is refunded by hand.
      if (order.paymentStatus !== 'paid' || !order.gatewayOrderId) {
        return { ok: false, refusal: 'NOT_REFUNDABLE' };
      }

      const [taken] = await tx
        .select({ paise: sql<string>`coalesce(sum(${refunds.amountPaise}), 0)` })
        .from(refunds)
        .where(and(eq(refunds.orderId, order.id), ne(refunds.status, 'failed')));
      const refundablePaise = Number(order.totalPaise) - Number(taken?.paise ?? 0);
      if (input.amountPaise > refundablePaise) {
        return { ok: false, refusal: 'OVER_REFUND', refundablePaise };
      }

      const [refund] = await tx
        .insert(refunds)
        .values({
          amountPaise: BigInt(input.amountPaise),
          orderId: order.id,
          reason: input.reason,
          refundId: input.refundId,
          requestedBy: input.requestedBy,
        })
        .returning(RETURN_REFUND);

      return { ok: true, gatewayOrderId: order.gatewayOrderId, refund: refund! };
    });
  }

  /**
   * Records how a refund ended. Only a pending refund is settled, so the
   * webhook, the reconciler and the request that opened it can all report the
   * same outcome and only the first one counts.
   *
   * Once the refunds that went through add up to the whole order, the order
   * itself is marked refunded.
   */
  async settle(
    refundId: string,
    outcome: {
      cfRefundId: string | null;
      failureReason: string | null;
      status: 'succeeded' | 'failed';
    },
  ): Promise<RefundRow | null> {
    return this.database.transaction(async (tx) => {
      // Lock the order first, as open() does, so refunds on one order settle
      // one at a time. Otherwise two partial refunds settling together could
      // each miss the other's amount and leave a fully refunded order paid.
      await tx.execute(sql`
        select o.id from orders.orders o
          join orders.refunds r on r.order_id = o.id
         where r.refund_id = ${refundId}
           for update of o
      `);

      const [settled] = await tx
        .update(refunds)
        .set({
          cfRefundId: outcome.cfRefundId,
          failureReason: outcome.status === 'failed' ? outcome.failureReason : null,
          settledAt: new Date(),
          status: outcome.status,
        })
        .where(and(eq(refunds.refundId, refundId), eq(refunds.status, 'pending')))
        .returning({ ...RETURN_REFUND, orderId: refunds.orderId });

      if (!settled) return null;

      if (settled.status === 'succeeded') {
        await tx.execute(sql`
          update orders.orders as o
             set payment_status = 'refunded', updated_at = now()
           where o.id = ${settled.orderId}
             and o.payment_status = 'paid'
             and o.total_paise = (
               select coalesce(sum(r.amount_paise), 0) from orders.refunds r
                where r.order_id = o.id and r.status = 'succeeded')
        `);
      }

      return {
        amountPaise: settled.amountPaise,
        cfRefundId: settled.cfRefundId,
        createdAt: settled.createdAt,
        failureReason: settled.failureReason,
        reason: settled.reason,
        refundId: settled.refundId,
        settledAt: settled.settledAt,
        status: settled.status,
      };
    });
  }

  /** Our refund ids still waiting on Cashfree, oldest first, with the Cashfree order each belongs to. */
  async listPending(olderThan: Date, limit: number) {
    return this.database
      .select({ gatewayOrderId: orders.gatewayOrderId, refundId: refunds.refundId })
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .where(and(eq(refunds.status, 'pending'), lt(refunds.createdAt, olderThan)))
      .orderBy(asc(refunds.createdAt))
      .limit(limit);
  }
}
