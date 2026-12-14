import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AWAITING_REVIEW, listings } from '../estate/estate.schema.js';
import { agentApplications, sellers, users } from '../identity/identity.schema.js';
import { normalisePhone } from '../identity/identity.service.js';
import { orders, PAID_AND_MOVING, refunds } from '../orders/orders.schema.js';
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
        // As in AgentApplicationsRepository.listForReview: sealed, or not yet.
        panLast4: sql<
          string | null
        >`coalesce(${agentApplications.panLast4}, right(${agentApplications.panNumber}, 4))`,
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
        .where(AWAITING_REVIEW),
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
          // A refunded order was still collected; what went back is counted
          // separately below, so neither number hides the other.
          collectedPaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} in ('paid', 'refunded')), 0)`,
          collectedThisMonthPaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} in ('paid', 'refunded') and ${orders.paidAt} >= ${monthStart.toISOString()}), 0)`,
          awaitingPaymentPaise: sql<string>`coalesce(sum(${orders.totalPaise}) filter (where ${orders.paymentStatus} not in ('paid', 'refunded')), 0)`,
          paidOrderCount: sql<number>`count(*) filter (where ${orders.paymentStatus} in ('paid', 'refunded'))::int`,
          unpaidOrderCount: sql<number>`count(*) filter (where ${orders.paymentStatus} not in ('paid', 'refunded'))::int`,
          refundedPaise: sql<string>`(select coalesce(sum(${refunds.amountPaise}), 0) from ${refunds} where ${refunds.status} = 'succeeded')`,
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
          gatewayPaymentId: orders.gatewayPaymentId,
          placedAt: orders.placedAt,
          paidAt: orders.paidAt,
          // Per row, but in the same query: twenty orders, one round trip.
          // The outer id is written out in full: in a single-table select
          // Drizzle renders ${orders.id} as a bare "id", which inside the
          // subquery would mean the refund's own id.
          refundedPaise: sql<string>`(select coalesce(sum(r.amount_paise), 0) from orders.refunds r where r.order_id = "orders"."orders"."id" and r.status = 'succeeded')`,
          refundingPaise: sql<string>`(select coalesce(sum(r.amount_paise), 0) from orders.refunds r where r.order_id = "orders"."orders"."id" and r.status = 'pending')`,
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
      refundedPaise: Number(money?.refundedPaise ?? 0),
      contactRevealsThisMonth: revealsThisMonth?.value ?? 0,
      contactRevealsAllTime: revealsAllTime?.value ?? 0,
      recentOrders: recent.map((row) => ({
        id: row.id,
        orderCode: row.orderCode,
        totalPaise: Number(row.totalPaise),
        paymentStatus: row.paymentStatus,
        gatewayPaymentId: row.gatewayPaymentId,
        placedAt: row.placedAt.toISOString(),
        paidAt: row.paidAt?.toISOString() ?? null,
        refundedPaise: Number(row.refundedPaise),
        refundingPaise: Number(row.refundingPaise),
      })),
    };
  }

  /**
   * Who is on the platform, and what they have actually done.
   *
   * The screen this feeds invented four users — USR-9982 and three siblings —
   * with invented transaction volumes. The counts here are subqueries rather
   * than joins because a user with three listings and two orders would
   * otherwise be six rows and every total would be multiplied out.
   *
   * The correlation is written out in full — `identity.users.id`, not an
   * interpolated column. Interpolating emitted a bare `"id"`, which inside
   * `estate.listings` binds to the listing's own id rather than the outer
   * user's, so every count came back zero instead of failing.
   */
  async listUsers(input: { query?: string; role?: string; limit?: number }) {
    const filters = [];

    if (input.query) {
      const like = `%${input.query.toLowerCase()}%`;
      filters.push(
        sql`(lower(coalesce(${users.fullName}, '')) like ${like} or ${users.phone} like ${like})`,
      );
    }

    // Anything that is not a role (the screen once offered "sellers") filters nothing.
    const role = users.role.enumValues.find((value) => value === input.role);
    if (role) filters.push(eq(users.role, role));

    return this.database
      .select({
        id: users.id,
        phone: users.phone,
        fullName: users.fullName,
        role: users.role,
        city: users.city,
        isOnboarded: users.isOnboarded,
        disabledAt: users.disabledAt,
        createdAt: users.createdAt,
        listingCount: sql<number>`(select count(*) from estate.listings l where l.posted_by_user_id = identity.users.id)::int`,
        providerCount: sql<number>`(select count(*) from trades.providers p where p.posted_by_user_id = identity.users.id)::int`,
        orderCount: sql<number>`(select count(*) from orders.orders o where o.user_id = identity.users.id)::int`,
      })
      .from(users)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(input.limit ?? 100);
  }

  /**
   * Any listing, in any status, from what a complaint names: its code, its
   * owner's number, or words from its title or the owner's name.
   *
   * The code and the number are exact matches on unique indexes, which is how
   * nearly every complaint arrives. Newest first, with the id breaking ties so
   * pages neither repeat nor skip a row.
   *
   * ponytail: title, name and city searches, and the unfiltered newest-first
   * list, scan and sort every listing; fine at today's size. An index on
   * (created_at desc, id desc) and a trigram index on title are the upgrade.
   */
  async searchListings(input: {
    query?: string;
    status?: (typeof listings.status.enumValues)[number];
    city?: string;
    limit: number;
    offset: number;
  }) {
    const filters: SQL[] = [];
    if (input.query) filters.push(listingMatch(input.query));
    if (input.status) filters.push(eq(listings.status, input.status));
    if (input.city) filters.push(sql`lower(${listings.city}) = ${input.city.toLowerCase()}`);

    const rows = await this.database
      .select({
        id: listings.id,
        listingCode: listings.listingCode,
        title: listings.title,
        status: listings.status,
        city: listings.city,
        localityPublic: listings.localityPublic,
        reviewerFeedback: listings.reviewerFeedback,
        createdAt: listings.createdAt,
        owner: { id: users.id, fullName: users.fullName, phone: users.phone },
      })
      .from(listings)
      .innerJoin(users, eq(listings.postedByUserId, users.id))
      .where(and(...filters))
      .orderBy(desc(listings.createdAt), desc(listings.id))
      // One more than asked for says whether there is a next page, without a count.
      .limit(input.limit + 1)
      .offset(input.offset);

    return { rows: rows.slice(0, input.limit), hasMore: rows.length > input.limit };
  }

  /**
   * Paid orders not yet delivered, oldest payment first; or, for `returns`,
   * orders refunded in full while a driver had them (a full refund turns a
   * dispatched order `cancelled`), so the goods go back to the seller.
   *
   * Never the customer's delivery code, its attempts or lock: with the code an
   * admin could mark delivered without the customer and start the seller's
   * payout clock. Nor the customer's name, phone or address.
   */
  async deliveriesForAdmin(input: { view: 'open' | 'returns'; limit: number; offset: number }) {
    const isReturns = input.view === 'returns';
    const rows = await this.database
      .select({
        orderCode: orders.orderCode,
        status: orders.status,
        paidAt: orders.paidAt,
        sellerName: sellers.businessName,
        deliveryPincode: orders.deliveryPincode,
        deliverySlot: orders.deliverySlot,
        totalPaise: orders.totalPaise,
        dispatchedAt: orders.dispatchedAt,
        collectorId: users.id,
        collectorName: users.fullName,
        collectorRole: users.role,
      })
      .from(orders)
      .leftJoin(sellers, eq(orders.sellerId, sellers.id))
      .leftJoin(users, eq(orders.driverId, users.id))
      .where(
        isReturns
          ? // A refund cancels only an order never delivered, so dispatched is enough.
            and(eq(orders.status, 'cancelled'), isNotNull(orders.dispatchedAt))
          : PAID_AND_MOVING,
      )
      // Stable across pages: ties on the time break on the order code.
      .orderBy(isReturns ? asc(orders.dispatchedAt) : asc(orders.paidAt), asc(orders.orderCode))
      // One more than asked for says whether there is a next page, without a count.
      .limit(input.limit + 1)
      .offset(input.offset);

    return {
      items: rows
        .slice(0, input.limit)
        .map(({ collectorId, collectorName, collectorRole, ...row }) => ({
          ...row,
          totalPaise: Number(row.totalPaise),
          collectedBy:
            collectorId === null
              ? null
              : { id: collectorId, name: collectorName, role: collectorRole },
        })),
      hasMore: rows.length > input.limit,
    };
  }

  async findUser(userId: string) {
    const [row] = await this.database
      .select({
        id: users.id,
        phone: users.phone,
        fullName: users.fullName,
        role: users.role,
        disabledAt: users.disabledAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row ?? null;
  }

  async setUserDisabled(userId: string, disabledAt: Date | null) {
    const [row] = await this.database
      .update(users)
      .set({ disabledAt, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({ id: users.id, disabledAt: users.disabledAt });

    return row ?? null;
  }

  /** Buyer to verifier or back. Null when the account is anything else by now. */
  async setVerifier(userId: string, verifier: boolean) {
    const [row] = await this.database
      .update(users)
      .set({ role: verifier ? 'verifier' : 'buyer', updatedAt: new Date() })
      // Also the no-op case, so asking twice is not an error.
      .where(and(eq(users.id, userId), inArray(users.role, ['buyer', 'verifier'])))
      .returning({ id: users.id, role: users.role });

    return row ?? null;
  }
}

/** A number as a caller reads it out: digits, with spaces, dashes, brackets or a leading +. */
const SPOKEN_PHONE = /^\+?[\d\s().-]{10,20}$/;

/** What a search box query means: a listing code, an owner's number, or words. */
function listingMatch(query: string): SQL {
  // PROP-2026-482913, however it was read out: any case, spaces or dashes.
  const code = /^PROP[\s-]*(\d{4})[\s-]*(\d+)$/i.exec(query);
  if (code) return eq(listings.listingCode, `PROP-${code[1]}-${code[2]}`);

  const digits = query.replace(/\D/g, '');
  if (SPOKEN_PHONE.test(query) && digits.length >= 10 && digits.length <= 15) {
    // A trunk 0 or an international 00 is dialling, not part of the number.
    const dialled = query.trimStart().startsWith('+') ? query : digits.replace(/^0+/, '');
    return eq(users.phone, normalisePhone(dialled));
  }

  const like = `%${query.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
  return or(ilike(listings.title, like), ilike(users.fullName, like))!;
}
