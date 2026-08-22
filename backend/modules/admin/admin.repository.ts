import { and, asc, count, desc, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { listings } from '../estate/estate.schema.js';
import { agentApplications, users } from '../identity/identity.schema.js';
import { orders } from '../orders/orders.schema.js';
import { contactReveals } from '../reveals/reveals.schema.js';
import { agents, ledgerEntries } from '../referral/referral.schema.js';
import { providers } from '../trades/trades.schema.js';

/**
 * The numbers behind the admin dashboard.
 *
 * Every one is counted at read time rather than stored. A dashboard whose
 * figures are maintained separately from the rows they describe drifts, and a
 * drifting number is worse than no number: someone makes a decision on it.
 */
export class AdminRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Agent applications waiting on a decision.
   *
   * PAN is masked here rather than at the edge. A reviewer needs to see that a
   * number was given and check its last digits against a document; nobody
   * needs the whole thing in a browser, a log, or a screenshot of one.
   */
  async listPendingKyc(limit = 50) {
    return this.database
      .select({
        id: agentApplications.id,
        referenceNumber: agentApplications.referenceNumber,
        agentType: agentApplications.agentType,
        status: agentApplications.status,
        primaryCity: agentApplications.primaryCity,
        panLast4: sql<string | null>`right(${agentApplications.panNumber}, 4)`,
        submittedAt: agentApplications.submittedAt,
        applicantName: users.fullName,
        applicantPhone: users.phone,
      })
      .from(agentApplications)
      .innerJoin(users, eq(agentApplications.userId, users.id))
      .where(sql`${agentApplications.status} not in ('approved', 'rejected')`)
      .orderBy(asc(agentApplications.submittedAt))
      .limit(limit);
  }

  async getOverview() {
    const [
      [userCount],
      [publishedListings],
      [awaitingReview],
      [providerCount],
      [orderTotals],
      [agentCount],
      [outstanding],
      [pendingKyc],
    ] = await Promise.all([
      this.database.select({ value: count() }).from(users),
      this.database
        .select({ value: count() })
        .from(listings)
        .where(eq(listings.status, 'published')),
      this.database
        .select({ value: count() })
        .from(listings)
        .where(and(eq(listings.status, 'published'), isNull(listings.reviewedAt))),
      this.database
        .select({ value: count() })
        .from(providers)
        .where(eq(providers.status, 'published')),
      this.database
        .select({
          orderCount: count(),
          // Orders store integer paise; coalesce so an empty table is zero
          // rather than null, which would render as "—" on a dashboard.
          //
          // Only orders that were actually paid. Summing every order counted
          // baskets nobody paid for as revenue — the dashboard read ₹22,722
          // collected while the real figure was zero.
          revenuePaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} = 'paid'), 0)`,
        })
        .from(orders),
      this.database.select({ value: count() }).from(agents),
      this.database
        .select({ points: sql<string>`coalesce(sum(${ledgerEntries.points}), 0)` })
        .from(ledgerEntries),
      // Anything not yet decided. Approved and rejected are finished; every
      // other status is something waiting on a person.
      this.database
        .select({ value: count() })
        .from(agentApplications)
        .where(sql`${agentApplications.status} not in ('approved', 'rejected')`),
    ]);

    return {
      agentCount: agentCount?.value ?? 0,
      awaitingReview: awaitingReview?.value ?? 0,
      orderCount: orderTotals?.orderCount ?? 0,
      outstandingCommissionPoints: Number(outstanding?.points ?? 0),
      pendingKycCount: pendingKyc?.value ?? 0,
      providerCount: providerCount?.value ?? 0,
      publishedListings: publishedListings?.value ?? 0,
      revenuePaise: Number(orderTotals?.revenuePaise ?? 0),
      userCount: userCount?.value ?? 0,
    };
  }

  /**
   * The money side of the platform, as it actually stands.
   *
   * This screen used to show ₹4,25,000 of "Monthly Revenue (Gold)" and
   * ₹1,12,500 of "Contact Reveals (Revenue)", both typed into the markup,
   * beside real withdrawal decisions. Every number here is counted.
   *
   * Collected and awaiting payment are kept apart deliberately: an order that
   * was placed and never paid for is not revenue, and summing the two together
   * is what made the dashboard claim money that had not arrived.
   */
  async getLedger(monthStart: Date) {
    const [[money], [revealsThisMonth], [revealsAllTime], recent] = await Promise.all([
      this.database
        .select({
          collectedPaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} = 'paid'), 0)`,
          collectedThisMonthPaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} = 'paid' and ${orders.paidAt} >= ${monthStart.toISOString()}), 0)`,
          awaitingPaymentPaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} <> 'paid'), 0)`,
          paidOrderCount: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'paid')::int`,
          unpaidOrderCount: sql<number>`count(*) filter (where ${orders.paymentStatus} <> 'paid')::int`,
        })
        .from(orders),
      this.database
        .select({ value: sql<number>`count(*)::int` })
        .from(contactReveals)
        .where(sql`${contactReveals.revealedAt} >= ${monthStart.toISOString()}`),
      this.database.select({ value: sql<number>`count(*)::int` }).from(contactReveals),
      this.database
        .select({
          id: orders.id,
          orderCode: orders.orderCode,
          totalPaise: orders.totalPaise,
          paymentStatus: orders.paymentStatus,
          razorpayPaymentId: orders.razorpayPaymentId,
          placedAt: orders.placedAt,
          paidAt: orders.paidAt,
        })
        .from(orders)
        .orderBy(desc(orders.placedAt))
        .limit(20),
    ]);

    return {
      collectedPaise: Number(money?.collectedPaise ?? 0),
      collectedThisMonthPaise: Number(money?.collectedThisMonthPaise ?? 0),
      awaitingPaymentPaise: Number(money?.awaitingPaymentPaise ?? 0),
      paidOrderCount: money?.paidOrderCount ?? 0,
      unpaidOrderCount: money?.unpaidOrderCount ?? 0,
      contactRevealsThisMonth: revealsThisMonth?.value ?? 0,
      contactRevealsAllTime: revealsAllTime?.value ?? 0,
      recentOrders: recent.map((row) => ({
        id: row.id,
        orderCode: row.orderCode,
        totalPaise: Number(row.totalPaise),
        paymentStatus: row.paymentStatus,
        razorpayPaymentId: row.razorpayPaymentId,
        placedAt: row.placedAt.toISOString(),
        paidAt: row.paidAt?.toISOString() ?? null,
      })),
    };
  }
}
