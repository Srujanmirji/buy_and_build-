import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { listings } from '../estate/estate.schema.js';
import { agentApplications, users } from '../identity/identity.schema.js';
import { orders } from '../orders/orders.schema.js';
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
          revenuePaise: sql<string>`coalesce(sum(${orders.totalPaise}), 0)`,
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
}
