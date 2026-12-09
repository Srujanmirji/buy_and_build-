import { and, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm';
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
   * A `payout` entry has no order, so it is counted on its own rather than
   * through the join.
   */
  async sellerBalances() {
    const money = (condition: ReturnType<typeof and>) =>
      sql<string>`coalesce(sum(${ledgerEntries.amountPaise}) filter (where ${condition}), 0)`;

    const isSale = eq(ledgerEntries.entryType, 'sale');
    const undelivered = and(isSale, isNull(orders.payoutReleaseAt));
    const stillHeld = and(isSale, isNotNull(orders.payoutReleaseAt), sql`${orders.payoutReleaseAt} > now()`);
    const released = and(isSale, lte(orders.payoutReleaseAt, sql`now()`));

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
   * happens until Cashfree Payouts is live.
   */
  async dueForRelease(limit = 200) {
    return this.database
      .select({
        orderCode: orders.orderCode,
        sellerId: sellers.id,
        sellerName: sellers.businessName,
        amountPaise: ledgerEntries.amountPaise,
        grossPaise: ledgerEntries.grossPaise,
        commissionPaise: ledgerEntries.commissionPaise,
        deliveredAt: orders.deliveredAt,
        releaseAt: orders.payoutReleaseAt,
      })
      .from(ledgerEntries)
      .innerJoin(orders, eq(orders.id, ledgerEntries.orderId))
      .innerJoin(sellers, eq(sellers.id, ledgerEntries.sellerId))
      .where(and(eq(ledgerEntries.entryType, 'sale'), lte(orders.payoutReleaseAt, sql`now()`)))
      .orderBy(orders.payoutReleaseAt)
      .limit(limit);
  }
}
