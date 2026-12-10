import { and, eq, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sellers } from '../identity/identity.schema.js';
import { orders } from '../orders/orders.schema.js';
import { ledgerEntries, settings } from './payouts.schema.js';

/** What the client had not decided when this was built. Editable, not compiled in. */
export const FALLBACK_HOLD_DAYS = 3;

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
  async sellerBalances() {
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
      .groupBy(sellers.id, sellers.businessName)
      .orderBy(sellers.businessName);
  }

  /**
   * Orders whose window has closed and whose money has not been sent.
   *
   * The list somebody works from when settling up by hand, which is how this
   * happens until Cashfree Payouts is live. One row per order, net of its
   * refunds: `amountPaise` is the seller's share left, `commissionPaise` what
   * the platform still keeps and `refundedPaise` what went back to the buyer.
   * A fully refunded order has nothing left to send and is not listed.
   */
  async dueForRelease(limit = 200) {
    const isSale = sql`${ledgerEntries.entryType} = 'sale'`;
    const isRefund = sql`${ledgerEntries.entryType} = 'refund'`;

    return this.database
      .select({
        orderCode: orders.orderCode,
        sellerId: sellers.id,
        sellerName: sellers.businessName,
        amountPaise: sql<string>`sum(${ledgerEntries.amountPaise})`,
        grossPaise: sql<string>`sum(${ledgerEntries.grossPaise}) filter (where ${isSale})`,
        commissionPaise: sql<string>`sum(${ledgerEntries.commissionPaise}) filter (where ${isSale})
          - coalesce(sum(${ledgerEntries.commissionPaise}) filter (where ${isRefund}), 0)`,
        refundedPaise: sql<string>`coalesce(sum(${ledgerEntries.grossPaise}) filter (where ${isRefund}), 0)`,
        deliveredAt: orders.deliveredAt,
        releaseAt: orders.payoutReleaseAt,
      })
      .from(ledgerEntries)
      .innerJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .innerJoin(sellers, eq(sellers.id, ledgerEntries.sellerId))
      .where(
        and(
          inArray(ledgerEntries.entryType, ['sale', 'refund']),
          lte(orders.payoutReleaseAt, sql`now()`),
        ),
      )
      .groupBy(orders.id, sellers.id)
      .having(sql`sum(${ledgerEntries.amountPaise}) > 0`)
      .orderBy(orders.payoutReleaseAt)
      .limit(limit);
  }
}
