import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, lte, min, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sellers, users } from '../identity/identity.schema.js';
import { orders, refunds } from '../orders/orders.schema.js';
import { ledgerEntries, settings } from './payouts.schema.js';

/** What the client had not decided when this was built. Editable, not compiled in. */
export const FALLBACK_HOLD_DAYS = 3;

export const DUE_PAGE_SIZE = 200;

export interface PayoutInput {
  payoutId: string;
  sellerId: string;
  orderCodes: string[];
  reference: string;
  amountPaise: number;
  adminId: string;
}

export interface PayoutBatchRow {
  payoutId: string;
  sellerId: string;
  amountPaise: number;
  paidOrderCodes: string[];
  nettedOrderCodes: string[];
  recordedAt: Date;
}

export type PayoutResult =
  | { ok: true; replayed: boolean; batch: PayoutBatchRow }
  | {
      ok: false;
      refusal: 'ORDER_NOT_PAYABLE' | 'AMOUNT_MISMATCH' | 'NOTHING_TO_PAY' | 'PAYOUT_ID_REUSED';
      detail: string;
    };

type Tx = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

/**
 * Money owed to sellers, and when it may leave.
 *
 * The ledger says what is owed and the order says when it was delivered; a
 * balance is the two read together. Nothing is stored twice, so nothing can
 * drift — the same reason the ledger has no balance column.
 */
export class PayoutsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * The hold period, or the fallback if nobody has ever set one.
   *
   * A missing settings row is not an error worth failing a delivery over. It
   * means the client has not chosen yet, and three days is what he said he was
   * deciding between.
   */
  async holdDays(): Promise<number> {
    const [row] = await this.database.select({ holdDays: settings.holdDays }).from(settings);

    return row?.holdDays ?? FALLBACK_HOLD_DAYS;
  }

  async setHoldDays(holdDays: number, updatedBy: string) {
    const [row] = await this.database
      .insert(settings)
      .values({ id: true, holdDays, updatedBy, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: settings.id,
        set: { holdDays, updatedBy, updatedAt: new Date() },
      })
      .returning({ holdDays: settings.holdDays, updatedAt: settings.updatedAt });

    return row;
  }

  /**
   * What each seller is owed, split by whether it can be paid yet.
   *
   * Four numbers, and the split is the whole point:
   *
   * - `awaitingDelivery` — paid for, not delivered. The clock has not started.
   * - `heldPaise` — delivered, still inside the damage window.
   * - `releasablePaise` — the window has closed. This is what can be sent.
   * - `paidOutPaise` — already sent, as a positive number for reading.
   *
   * A refund is counted with its order's sale, so each bucket is net of what
   * went back to buyers. A refund after the seller was paid can take
   * `owedNow` below zero: the seller owes it back from the next payout.
   *
   * A `payout` entry has no order, so it is counted on its own rather than
   * through the join.
   */
  /** Every seller's balance, or one seller's when `sellerId` is given. */
  async sellerBalances(sellerId?: string) {
    const money = (condition: ReturnType<typeof and>) =>
      sql<string>`coalesce(sum(${ledgerEntries.amountPaise}) filter (where ${condition}), 0)`;

    const isOrderMoney = inArray(ledgerEntries.entryType, ['sale', 'refund']);
    const undelivered = and(isOrderMoney, isNull(orders.payoutReleaseAt));
    const stillHeld = and(isOrderMoney, isNotNull(orders.payoutReleaseAt), sql`${orders.payoutReleaseAt} > now()`);
    const released = and(isOrderMoney, lte(orders.payoutReleaseAt, sql`now()`));

    return this.database
      .select({
        sellerId: sellers.id,
        sellerName: sellers.businessName,
        awaitingDeliveryPaise: money(undelivered),
        heldPaise: money(stillHeld),
        releasablePaise: money(released),
        paidOutPaise: sql<string>`coalesce(-sum(${ledgerEntries.amountPaise}) filter (where ${ledgerEntries.entryType} = 'payout'), 0)`,
        adjustmentPaise: sql<string>`coalesce(sum(${ledgerEntries.amountPaise}) filter (where ${ledgerEntries.entryType} = 'adjustment'), 0)`,
      })
      .from(ledgerEntries)
      .innerJoin(sellers, eq(sellers.id, ledgerEntries.sellerId))
      .leftJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .where(sellerId === undefined ? undefined : eq(ledgerEntries.sellerId, sellerId))
      .groupBy(sellers.id, sellers.businessName)
      .orderBy(sellers.businessName);
  }

  /**
   * One seller's ledger, newest first, a page at a time, and when their
   * earliest held money comes out of its hold.
   */
  async statementEntries(sellerId: string, page: number, limit: number) {
    const mine = eq(ledgerEntries.sellerId, sellerId);
    // Orders still inside their hold that have money left in them: a fully
    // refunded order keeps its release date but releases nothing.
    const heldOrders = this.database
      .select({ releaseAt: sql<Date>`${orders.payoutReleaseAt}`.as('release_at') })
      .from(ledgerEntries)
      .innerJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .where(
        and(
          mine,
          inArray(ledgerEntries.entryType, ['sale', 'refund']),
          gt(orders.payoutReleaseAt, sql`now()`),
        ),
      )
      .groupBy(orders.id, orders.payoutReleaseAt)
      .having(sql`sum(${ledgerEntries.amountPaise}) > 0`)
      .as('held_orders');
    const [items, [counted], [held]] = await Promise.all([
      this.database
        .select({
          id: ledgerEntries.id,
          entryType: ledgerEntries.entryType,
          amountPaise: ledgerEntries.amountPaise,
          grossPaise: ledgerEntries.grossPaise,
          commissionPaise: ledgerEntries.commissionPaise,
          orderCode: orders.orderCode,
          note: ledgerEntries.note,
          createdAt: ledgerEntries.createdAt,
        })
        .from(ledgerEntries)
        .leftJoin(orders, eq(orders.id, ledgerEntries.orderId))
        .where(mine)
        .orderBy(desc(ledgerEntries.createdAt), desc(ledgerEntries.id))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.select({ total: count() }).from(ledgerEntries).where(mine),
      this.database
        .select({ nextReleaseAt: min(heldOrders.releaseAt) })
        .from(heldOrders),
    ]);

    return { items, total: counted?.total ?? 0, nextReleaseAt: held?.nextReleaseAt ?? null };
  }

  /**
   * Orders whose window has closed and whose money has not been sent.
   *
   * The list somebody works from when settling up by hand, which is how this
   * happens until Cashfree Payouts is live. One row per order: `amountPaise`
   * is what is left to send, net of refunds, payouts and adjustments, so an
   * order drops off once it is paid. `refundedPaise` is what went back to the
   * buyer and `commissionPaise` what the platform still keeps: the sale, less
   * that, less the seller's part. Oldest release first, a page at a time, with
   * the total across pages.
   *
   * Refunds are read from `orders.refunds`, not from their ledger rows: one too
   * small to move the seller's share writes none. An order refunded before
   * refunds reached the ledger has none either, and can show a commission below
   * zero, because nothing was taken from the seller.
   */
  async dueForRelease({
    sellerId,
    page = 1,
    limit = DUE_PAGE_SIZE,
  }: { sellerId?: string; page?: number; limit?: number } = {}) {
    const isSale = sql`${ledgerEntries.entryType} = 'sale'`;
    const isOrderMoney = sql`${ledgerEntries.entryType} in ('sale', 'refund')`;
    const saleGross = sql`sum(${ledgerEntries.grossPaise}) filter (where ${isSale})`;
    // A subquery, not a join: a join would repeat each ledger row per refund.
    const refunded = sql`(select coalesce(sum(r.amount_paise), 0) from orders.refunds r
      where r.order_id = ${orders.id} and r.status = 'succeeded')`;

    const due = this.database
      .select({
        orderCode: sql<string>`${orders.orderCode}`.as('order_code'),
        sellerId: sql<string>`${sellers.id}`.as('seller_id'),
        sellerName: sql<string>`${sellers.businessName}`.as('seller_name'),
        amountPaise: sql<string>`sum(${ledgerEntries.amountPaise})`.as('amount_paise'),
        grossPaise: sql<string>`${saleGross}`.as('gross_paise'),
        commissionPaise: sql<string>`${saleGross} - ${refunded}
          - sum(${ledgerEntries.amountPaise}) filter (where ${isOrderMoney})`.as('commission_paise'),
        refundedPaise: sql<string>`${refunded}`.as('refunded_paise'),
        deliveredAt: sql<Date | null>`${orders.deliveredAt}`.as('delivered_at'),
        releaseAt: sql<Date | null>`${orders.payoutReleaseAt}`.as('release_at'),
      })
      .from(ledgerEntries)
      .innerJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .innerJoin(sellers, eq(sellers.id, ledgerEntries.sellerId))
      .where(
        and(
          lte(orders.payoutReleaseAt, sql`now()`),
          sellerId === undefined ? undefined : eq(ledgerEntries.sellerId, sellerId),
        ),
      )
      .groupBy(orders.id, sellers.id)
      .having(sql`sum(${ledgerEntries.amountPaise}) > 0`)
      .as('due');

    const [rows, [counted], owedBackPaise] = await Promise.all([
      this.database
        .select()
        .from(due)
        .orderBy(asc(due.releaseAt), asc(due.orderCode))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.select({ total: count() }).from(due),
      sellerId === undefined ? null : this.owedBack(sellerId),
    ]);

    return {
      items: rows.map((row) => ({
        ...row,
        // Read through a subquery, so the driver hands back text, not a Date.
        deliveredAt: row.deliveredAt === null ? null : new Date(row.deliveredAt),
        releaseAt: row.releaseAt === null ? null : new Date(row.releaseAt),
      })),
      total: Number(counted?.total ?? 0),
      owedBackPaise,
    };
  }

  /**
   * What a seller owes back after refunds on orders already paid out: the sum
   * of every order of theirs whose net is below zero, as a positive number.
   * The next payout to them is this much smaller.
   */
  private async owedBack(sellerId: string): Promise<number> {
    const perOrder = this.database
      .select({ net: sql<string>`sum(${ledgerEntries.amountPaise})`.as('net') })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.sellerId, sellerId), isNotNull(ledgerEntries.orderId)))
      .groupBy(ledgerEntries.orderId)
      .having(sql`sum(${ledgerEntries.amountPaise}) < 0`)
      .as('per_order');
    const [row] = await this.database
      .select({ owed: sql<string>`coalesce(-sum(${perOrder.net}), 0)` })
      .from(perOrder);
    return Number(row?.owed ?? 0);
  }

  /**
   * Records money sent to a seller against the orders it paid for.
   *
   * One transaction, one seller at a time (an advisory lock on the seller),
   * with every order it touches locked against a refund landing halfway. Each
   * listed order gets a payout row equal to minus its net. Each of the
   * seller's orders that owes money back after a refund gets an adjustment
   * row equal to plus that, so its net returns to zero and the same money is
   * never netted twice. Nothing is written unless every check passes.
   */
  async recordPayout(input: PayoutInput): Promise<PayoutResult> {
    return this.database.transaction(async (tx) => {
      // The payout id first, then the seller, always in that order: one id can
      // never become two batches, even when sent for two sellers at once.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`payout:${input.payoutId}`}, 0))`,
      );
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`payouts:${input.sellerId}`}, 0))`,
      );

      const existing = await this.batch(tx, input.payoutId);
      if (existing !== null) {
        const same =
          existing.sellerId === input.sellerId &&
          existing.amountPaise === input.amountPaise &&
          [...existing.paidOrderCodes].sort().join() === [...input.orderCodes].sort().join();
        return same
          ? { ok: true, replayed: true, batch: existing }
          : {
              ok: false,
              refusal: 'PAYOUT_ID_REUSED',
              detail: 'This payout id was already used for a different payout.',
            };
      }

      const listed = await tx
        .select({
          id: orders.id,
          orderCode: orders.orderCode,
          sellerId: orders.sellerId,
          paymentStatus: orders.paymentStatus,
          isReleased: sql<boolean>`coalesce(${orders.payoutReleaseAt} <= now(), false)`,
        })
        .from(orders)
        .where(inArray(orders.orderCode, input.orderCodes))
        .orderBy(asc(orders.id))
        .for('update');

      const owingIds = (
        await tx
          .select({ orderId: ledgerEntries.orderId })
          .from(ledgerEntries)
          .where(and(eq(ledgerEntries.sellerId, input.sellerId), isNotNull(ledgerEntries.orderId)))
          .groupBy(ledgerEntries.orderId)
          .having(sql`sum(${ledgerEntries.amountPaise}) < 0`)
      ).flatMap((row) => (row.orderId === null ? [] : [row.orderId]));
      const owing =
        owingIds.length === 0
          ? []
          : await tx
              .select({ id: orders.id, orderCode: orders.orderCode })
              .from(orders)
              .where(inArray(orders.id, owingIds))
              .orderBy(asc(orders.id))
              .for('update');

      // Read after the locks, so a refund or batch that got there first is seen.
      const ids = [...listed.map((row) => row.id), ...owing.map((row) => row.id)];
      const nets = new Map(
        ids.length === 0
          ? []
          : (
              await tx
                .select({ orderId: ledgerEntries.orderId, net: sql<string>`sum(${ledgerEntries.amountPaise})` })
                .from(ledgerEntries)
                .where(inArray(ledgerEntries.orderId, ids))
                .groupBy(ledgerEntries.orderId)
            ).map((row) => [row.orderId, Number(row.net)]),
      );
      const refunding = new Set(
        listed.length === 0
          ? []
          : (
              await tx
                .select({ orderId: refunds.orderId })
                .from(refunds)
                .where(
                  and(
                    inArray(
                      refunds.orderId,
                      listed.map((row) => row.id),
                    ),
                    eq(refunds.status, 'pending'),
                  ),
                )
            ).map((row) => row.orderId),
      );

      const byCode = new Map(listed.map((row) => [row.orderCode, row]));
      for (const code of input.orderCodes) {
        const order = byCode.get(code);
        const why =
          order === undefined || order.sellerId !== input.sellerId
            ? 'is not an order of this seller'
            : order.paymentStatus !== 'paid'
              ? `has its payment marked ${order.paymentStatus}, so nothing is owed for it`
              : !order.isReleased
                ? 'is still inside its hold period'
                : refunding.has(order.id)
                  ? 'has a refund still in progress'
                  : (nets.get(order.id) ?? 0) <= 0
                    ? 'has nothing left to pay'
                    : null;
        if (why !== null) {
          return { ok: false, refusal: 'ORDER_NOT_PAYABLE', detail: `${code} ${why}.` };
        }
      }

      const paid = input.orderCodes.map((code) => {
        const order = byCode.get(code)!;
        return { ...order, net: nets.get(order.id)! };
      });
      const netted = owing
        .map((order) => ({ ...order, net: nets.get(order.id) ?? 0 }))
        .filter((order) => order.net < 0);
      const owedBack = -netted.reduce((sum, order) => sum + order.net, 0);
      const computed = paid.reduce((sum, order) => sum + order.net, 0) - owedBack;

      if (computed <= 0) {
        return {
          ok: false,
          refusal: 'NOTHING_TO_PAY',
          detail: `This seller owes back ${rupees(owedBack)}, as much as these orders come to. Add more orders to the payout.`,
        };
      }
      if (computed !== input.amountPaise) {
        return {
          ok: false,
          refusal: 'AMOUNT_MISMATCH',
          detail: `These orders come to ${rupees(computed)}${
            owedBack > 0 ? ` after ${rupees(owedBack)} owed back from refunds` : ''
          }, not ${rupees(input.amountPaise)}.`,
        };
      }

      const common = {
        sellerId: input.sellerId,
        payoutBatchId: input.payoutId,
        createdBy: input.adminId,
      };
      await tx.insert(ledgerEntries).values([
        ...paid.map((order) => ({
          ...common,
          entryType: 'payout' as const,
          orderId: order.id,
          amountPaise: BigInt(-order.net),
          note: `Paid by bank transfer, reference ${input.reference}, payout ${input.payoutId}`,
        })),
        ...netted.map((order) => ({
          ...common,
          entryType: 'adjustment' as const,
          orderId: order.id,
          amountPaise: BigInt(-order.net),
          note: `Owed back after a refund, taken off payout ${input.payoutId} (reference ${input.reference})`,
        })),
      ]);

      return { ok: true, replayed: false, batch: (await this.batch(tx, input.payoutId))! };
    });
  }

  /**
   * Recorded seller payout batches, newest first, for reconciliation & audit.
   */
  async payoutHistory({
    sellerId,
    page = 1,
    limit = 25,
  }: { sellerId?: string; page?: number; limit?: number } = {}) {
    const baseWhere = and(
      isNotNull(ledgerEntries.payoutBatchId),
      sellerId === undefined ? undefined : eq(ledgerEntries.sellerId, sellerId),
    );

    const batches = this.database
      .select({
        payoutId: sql<string>`${ledgerEntries.payoutBatchId}`.as('payout_id'),
        sellerId: sql<string>`${ledgerEntries.sellerId}`.as('seller_id'),
        sellerName: sql<string>`${sellers.businessName}`.as('seller_name'),
        amountPaise: sql<string>`-sum(${ledgerEntries.amountPaise})`.as('amount_paise'),
        sampleNote: sql<string>`min(${ledgerEntries.note}) filter (where ${ledgerEntries.entryType} = 'payout')`.as('sample_note'),
        paidOrderCodes: sql<string[]>`coalesce(array_agg(${orders.orderCode} order by ${orders.orderCode}) filter (where ${ledgerEntries.entryType} = 'payout'), '{}'::text[])`.as('paid_order_codes'),
        nettedOrderCodes: sql<string[]>`coalesce(array_agg(${orders.orderCode} order by ${orders.orderCode}) filter (where ${ledgerEntries.entryType} = 'adjustment'), '{}'::text[])`.as('netted_order_codes'),
        recordedByName: sql<string | null>`max(${users.fullName})`.as('recorded_by_name'),
        recordedAt: sql<Date>`min(${ledgerEntries.createdAt})`.as('recorded_at'),
      })
      .from(ledgerEntries)
      .innerJoin(sellers, eq(sellers.id, ledgerEntries.sellerId))
      .leftJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .leftJoin(users, eq(users.id, ledgerEntries.createdBy))
      .where(baseWhere)
      .groupBy(ledgerEntries.payoutBatchId, ledgerEntries.sellerId, sellers.businessName)
      .as('payout_batches');

    const [rows, [counted]] = await Promise.all([
      this.database
        .select()
        .from(batches)
        .orderBy(desc(batches.recordedAt))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.select({ total: count() }).from(batches),
    ]);

    return {
      items: rows.map((row) => {
        const refMatch = /reference\s+([^,]+),\s*payout/i.exec(row.sampleNote ?? '');
        return {
          payoutId: row.payoutId,
          sellerId: row.sellerId,
          sellerName: row.sellerName,
          amountPaise: Number(row.amountPaise ?? 0),
          reference: refMatch ? refMatch[1]!.trim() : null,
          paidOrderCodes: row.paidOrderCodes ?? [],
          nettedOrderCodes: row.nettedOrderCodes ?? [],
          recordedByName: row.recordedByName ?? null,
          recordedAt: new Date(row.recordedAt),
        };
      }),
      total: Number(counted?.total ?? 0),
    };
  }

  /** A recorded batch, read back from its own rows, or null. */
  private async batch(tx: Tx, payoutId: string): Promise<PayoutBatchRow | null> {
    const rows = await tx
      .select({
        sellerId: ledgerEntries.sellerId,
        entryType: ledgerEntries.entryType,
        amountPaise: ledgerEntries.amountPaise,
        orderCode: orders.orderCode,
        createdAt: ledgerEntries.createdAt,
      })
      .from(ledgerEntries)
      .innerJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .where(eq(ledgerEntries.payoutBatchId, payoutId))
      .orderBy(asc(orders.orderCode));
    if (rows.length === 0) return null;

    const codes = (type: string) =>
      rows.filter((row) => row.entryType === type).map((row) => row.orderCode);
    return {
      payoutId,
      sellerId: rows[0]!.sellerId,
      // What left the bank: payouts out, less what was owed back.
      amountPaise: -rows.reduce((sum, row) => sum + Number(row.amountPaise), 0),
      paidOrderCodes: codes('payout'),
      nettedOrderCodes: codes('adjustment'),
      recordedAt: rows[0]!.createdAt,
    };
  }
}
