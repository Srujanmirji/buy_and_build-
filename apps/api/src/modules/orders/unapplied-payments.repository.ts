import { and, asc, eq, inArray, lt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { Executor } from '../notifications/notifications.repository.js';
import { orders, unappliedPayments } from './orders.schema.js';
import { orderCodeOf, refundIdFor, unappliedReason, type UnappliedReason } from './unapplied.js';

/** A payment as held, with who and what it belongs to. */
export interface HeldPayment {
  id: string;
  orderId: string | null;
  orderCode: string | null;
  buyerUserId: string | null;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  amountPaise: bigint;
  reason: UnappliedReason;
  status: 'open' | 'refunding' | 'refunded' | 'resolved';
  refundId: string | null;
  refundAttempts: number;
  refundFailure: string | null;
  createdAt: Date;
  settledAt: Date | null;
}

const RETURN_HELD = {
  id: unappliedPayments.id,
  orderId: unappliedPayments.orderId,
  orderCode: orders.orderCode,
  buyerUserId: orders.userId,
  gatewayOrderId: unappliedPayments.gatewayOrderId,
  gatewayPaymentId: unappliedPayments.gatewayPaymentId,
  amountPaise: unappliedPayments.amountPaise,
  reason: unappliedPayments.reason,
  status: unappliedPayments.status,
  refundId: unappliedPayments.refundId,
  refundAttempts: unappliedPayments.refundAttempts,
  refundFailure: unappliedPayments.refundFailure,
  createdAt: unappliedPayments.createdAt,
  settledAt: unappliedPayments.settledAt,
};

const ORDER_FOR_PAYMENT = {
  id: orders.id,
  gatewayOrderId: orders.gatewayOrderId,
  gatewayPaymentId: orders.gatewayPaymentId,
  paymentStatus: orders.paymentStatus,
  status: orders.status,
  totalPaise: orders.totalPaise,
};

export type StartRefund =
  { ok: true; held: HeldPayment } | { ok: false; refusal: 'NOT_FOUND' | 'NOT_REFUNDABLE' };

export type Resolve =
  { ok: true; held: HeldPayment } | { ok: false; refusal: 'NOT_FOUND' | 'NOT_OPEN' };

export class UnappliedPaymentsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Holds a successful payment its order can't take, once per Cashfree
   * payment, and runs `alsoInTransaction` only the first time, so the buyer is
   * told once however often the payment is reported. Null when the order can
   * take it after all, or it is the order's own payment reported again;
   * `unknownOrder` when the Cashfree order names no order of ours.
   *
   * The order is found by the Cashfree order the money was paid on, or, for a
   * payment on an attempt since replaced, by the order code inside its id.
   */
  async hold(
    gatewayOrderId: string,
    payment: { amountPaise: number; paymentId: string },
    alsoInTransaction?: (tx: Executor, held: HeldPayment) => Promise<void>,
  ): Promise<(HeldPayment & { isNew: boolean }) | { unknownOrder: true } | null> {
    return this.database.transaction(async (tx) => {
      const existing = await this.find(
        tx,
        eq(unappliedPayments.gatewayPaymentId, payment.paymentId),
      );
      if (existing) return { ...existing, isNew: false };

      const [byAttempt] = await tx
        .select(ORDER_FOR_PAYMENT)
        .from(orders)
        .where(eq(orders.gatewayOrderId, gatewayOrderId))
        .limit(1);
      const code = byAttempt ? null : orderCodeOf(gatewayOrderId);
      const [byCode] = code
        ? await tx.select(ORDER_FOR_PAYMENT).from(orders).where(eq(orders.orderCode, code)).limit(1)
        : [];
      const order = byAttempt ?? byCode;

      // A Cashfree order naming none of ours is not ours to give back: the
      // webhook is registered for the whole account, so a payment link made in
      // the dashboard arrives here too.
      if (!order) return { unknownOrder: true as const };
      const reason = unappliedReason(
        { ...order, totalPaise: Number(order.totalPaise) },
        payment,
        gatewayOrderId,
      );
      if (reason === null) return null;

      const [inserted] = await tx
        .insert(unappliedPayments)
        .values({
          gatewayOrderId,
          gatewayPaymentId: payment.paymentId,
          orderId: order?.id ?? null,
          amountPaise: BigInt(payment.amountPaise),
          reason,
        })
        .onConflictDoNothing({ target: unappliedPayments.gatewayPaymentId })
        .returning({ id: unappliedPayments.id });

      // Another report of the same payment got there in the same moment.
      const held = await this.find(tx, eq(unappliedPayments.gatewayPaymentId, payment.paymentId));
      if (!held) throw new Error(`hold: payment ${payment.paymentId} neither inserted nor found`);
      if (inserted && alsoInTransaction) await alsoInTransaction(tx, held);
      return { ...held, isNew: inserted !== undefined };
    });
  }

  /** What staff still have to deal with, oldest first. */
  async listActive(limit: number): Promise<HeldPayment[]> {
    return this.select(this.database)
      .where(inArray(unappliedPayments.status, ['open', 'refunding']))
      .orderBy(asc(unappliedPayments.createdAt))
      .limit(limit);
  }

  async findById(id: string): Promise<HeldPayment | null> {
    return this.find(this.database, eq(unappliedPayments.id, id));
  }

  /**
   * Starts a refund: only from `open`, under the row lock, so two presses send
   * one refund. Each attempt gets its own refund id, so one Cashfree refused
   * can be tried again.
   */
  async startRefund(id: string, adminUserId: string): Promise<StartRefund> {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .select({
          gatewayPaymentId: unappliedPayments.gatewayPaymentId,
          refundAttempts: unappliedPayments.refundAttempts,
          status: unappliedPayments.status,
        })
        .from(unappliedPayments)
        .where(eq(unappliedPayments.id, id))
        .for('update');
      if (!row) return { ok: false, refusal: 'NOT_FOUND' };
      if (row.status !== 'open') return { ok: false, refusal: 'NOT_REFUNDABLE' };

      const attempt = row.refundAttempts + 1;
      await tx
        .update(unappliedPayments)
        .set({
          status: 'refunding',
          refundAttempts: attempt,
          refundId: refundIdFor(row.gatewayPaymentId, attempt),
          refundFailure: null,
          handledBy: adminUserId,
          updatedAt: new Date(),
        })
        .where(eq(unappliedPayments.id, id));

      const held = await this.find(tx, eq(unappliedPayments.id, id));
      if (!held) throw new Error(`startRefund: ${id} vanished under its own lock`);
      return { ok: true, held };
    });
  }

  /**
   * Settles a refund in flight, once, whichever report gets here first: one
   * that went through is `refunded`, and runs `alsoInTransaction`; one refused
   * goes back to `open` with Cashfree's words. Null for a refund not ours, or
   * already settled.
   */
  async settleRefund(
    refundId: string,
    outcome: {
      cfRefundId: string | null;
      failureReason: string | null;
      status: 'succeeded' | 'failed';
    },
    alsoInTransaction?: (tx: Executor, held: HeldPayment) => Promise<void>,
  ): Promise<HeldPayment | null> {
    return this.database.transaction(async (tx) => {
      const isRefunded = outcome.status === 'succeeded';
      const [settled] = await tx
        .update(unappliedPayments)
        .set(
          isRefunded
            ? {
                status: 'refunded',
                cfRefundId: outcome.cfRefundId,
                settledAt: new Date(),
                updatedAt: new Date(),
              }
            : {
                status: 'open',
                refundFailure: (outcome.failureReason ?? 'Cashfree refused the refund.').slice(
                  0,
                  300,
                ),
                updatedAt: new Date(),
              },
        )
        .where(
          and(eq(unappliedPayments.refundId, refundId), eq(unappliedPayments.status, 'refunding')),
        )
        .returning({ id: unappliedPayments.id });
      if (!settled) return null;

      const held = await this.find(tx, eq(unappliedPayments.id, settled.id));
      if (!held) throw new Error(`settleRefund: ${settled.id} vanished in its own transaction`);
      if (isRefunded && alsoInTransaction) await alsoInTransaction(tx, held);
      return held;
    });
  }

  /**
   * Marks a refund as asked about, so the next run asks about others first: a
   * batch Cashfree hasn't settled must not keep newer ones from being checked.
   */
  async markChecked(refundId: string): Promise<void> {
    await this.database
      .update(unappliedPayments)
      .set({ updatedAt: new Date() })
      .where(
        and(eq(unappliedPayments.refundId, refundId), eq(unappliedPayments.status, 'refunding')),
      );
  }

  /** Refunds still waiting on Cashfree, least recently asked about first, with the Cashfree order each was sent to. */
  async listRefunding(olderThan: Date, limit: number) {
    return this.database
      .select({
        gatewayOrderId: unappliedPayments.gatewayOrderId,
        refundId: unappliedPayments.refundId,
      })
      .from(unappliedPayments)
      .where(
        and(eq(unappliedPayments.status, 'refunding'), lt(unappliedPayments.updatedAt, olderThan)),
      )
      .orderBy(asc(unappliedPayments.updatedAt))
      .limit(limit);
  }

  /** Closes an open one handled another way; never one being refunded or done. */
  async resolve(id: string, adminUserId: string, note: string): Promise<Resolve> {
    const [row] = await this.database
      .update(unappliedPayments)
      .set({
        status: 'resolved',
        resolutionNote: note,
        handledBy: adminUserId,
        settledAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(unappliedPayments.id, id), eq(unappliedPayments.status, 'open')))
      .returning({ id: unappliedPayments.id });
    if (!row) {
      return { ok: false, refusal: (await this.findById(id)) ? 'NOT_OPEN' : 'NOT_FOUND' };
    }
    const held = await this.findById(id);
    if (!held) throw new Error(`resolve: ${id} vanished after resolving`);
    return { ok: true, held };
  }

  private select(executor: Executor) {
    return executor
      .select(RETURN_HELD)
      .from(unappliedPayments)
      .leftJoin(orders, eq(orders.id, unappliedPayments.orderId));
  }

  private async find(
    executor: Executor,
    where: ReturnType<typeof eq>,
  ): Promise<HeldPayment | null> {
    const [row] = await this.select(executor).where(where).limit(1);
    return row ?? null;
  }
}
