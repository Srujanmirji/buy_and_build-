import { and, desc, eq, gt, inArray, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { users } from '../identity/identity.schema.js';
import {
  subscriptions,
  type Gateway,
  type Plan,
  type SubscriptionStatus,
} from './billing.schema.js';

export interface SubscriptionRow {
  checkedAt: Date;
  cancelRequestedAt: Date | null;
  currentPeriodEnd: Date | null;
  gateway: Gateway;
  gatewaySubscriptionId: string;
  id: string;
  plan: Plan;
  pricePaise: bigint;
  productId: string | null;
  sessionId: string | null;
  status: SubscriptionStatus;
  userId: string;
}

const COLUMNS = {
  checkedAt: subscriptions.checkedAt,
  cancelRequestedAt: subscriptions.cancelRequestedAt,
  currentPeriodEnd: subscriptions.currentPeriodEnd,
  gateway: subscriptions.gateway,
  gatewaySubscriptionId: subscriptions.gatewaySubscriptionId,
  id: subscriptions.id,
  plan: subscriptions.plan,
  pricePaise: subscriptions.pricePaise,
  productId: subscriptions.productId,
  sessionId: subscriptions.sessionId,
  status: subscriptions.status,
  userId: subscriptions.userId,
};

/** A member whose membership is paid up: active, or cancelled but not yet at the end of what they paid for. */
const ENTITLED = (now: Date) =>
  or(
    eq(subscriptions.status, 'active'),
    and(eq(subscriptions.status, 'cancelled'), gt(subscriptions.currentPeriodEnd, now)),
  );

/** One line of the staff list: who holds a membership, from which store, and how it stands. */
export interface AdminMembershipRow {
  cancelRequestedAt: Date | null;
  createdAt: Date;
  currentPeriodEnd: Date | null;
  fullName: string | null;
  gateway: Gateway;
  id: string;
  phone: string;
  plan: Plan;
  pricePaise: bigint;
  status: SubscriptionStatus;
  userId: string;
}

export interface AdminMembershipCount {
  count: number;
  gateway: Gateway;
  status: SubscriptionStatus;
}

/** In flight: the one-open-per-member index covers exactly these. */
const OPEN = ['pending', 'active', 'on_hold'] as const;

export class BillingRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** Cast once: the column is text so the CHECK, not a type, owns the values. */
  private static asRow(
    row: Omit<SubscriptionRow, 'status' | 'plan' | 'gateway'> & {
      gateway: string;
      plan: string;
      status: string;
    },
  ): SubscriptionRow {
    return {
      ...row,
      gateway: row.gateway as Gateway,
      plan: row.plan as Plan,
      status: row.status as SubscriptionStatus,
    };
  }

  async findOpenForUser(userId: string, plan: Plan): Promise<SubscriptionRow | null> {
    const [row] = await this.database
      .select(COLUMNS)
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.userId, userId),
          eq(subscriptions.plan, plan),
          inArray(subscriptions.status, [...OPEN]),
        ),
      )
      .limit(1);
    return row ? BillingRepository.asRow(row) : null;
  }

  /** The member's newest subscription of any status: what the page shows. */
  async findLatestForUser(userId: string, plan: Plan): Promise<SubscriptionRow | null> {
    const [row] = await this.database
      .select(COLUMNS)
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.plan, plan)))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);
    return row ? BillingRepository.asRow(row) : null;
  }

  async findByGatewayId(gatewaySubscriptionId: string): Promise<SubscriptionRow | null> {
    const [row] = await this.database
      .select(COLUMNS)
      .from(subscriptions)
      .where(eq(subscriptions.gatewaySubscriptionId, gatewaySubscriptionId))
      .limit(1);
    return row ? BillingRepository.asRow(row) : null;
  }

  /**
   * Opens a pending subscription, or null when the member already has one open
   * (the unique index decides, so two taps at once cannot both win).
   */
  async insertPending(input: {
    gatewaySubscriptionId: string;
    plan: Plan;
    pricePaise: bigint;
    userId: string;
  }): Promise<SubscriptionRow | null> {
    const [row] = await this.database
      .insert(subscriptions)
      // Nothing has been asked of Cashfree yet: any first answer is newer.
      .values({ ...input, checkedAt: new Date(0) })
      .onConflictDoNothing()
      .returning(COLUMNS);
    return row ? BillingRepository.asRow(row) : null;
  }

  /**
   * Records an app-store purchase already verified with the store, or null when
   * the member already has one open or the id is already recorded (the unique
   * indexes decide, so two taps at once cannot both win).
   */
  async insertStore(input: {
    checkedAt: Date;
    currentPeriodEnd: Date | null;
    gateway: 'apple' | 'play';
    plan: Plan;
    pricePaise: bigint;
    productId: string;
    purchaseId: string;
    status: SubscriptionStatus;
    userId: string;
  }): Promise<SubscriptionRow | null> {
    const [row] = await this.database
      .insert(subscriptions)
      .values({
        checkedAt: input.checkedAt,
        currentPeriodEnd: input.currentPeriodEnd,
        gateway: input.gateway,
        gatewaySubscriptionId: input.purchaseId,
        plan: input.plan,
        pricePaise: input.pricePaise,
        productId: input.productId,
        status: input.status,
        userId: input.userId,
      })
      .onConflictDoNothing()
      .returning(COLUMNS);
    return row ? BillingRepository.asRow(row) : null;
  }

  /**
   * Notes that Cashfree was asked about this one, whatever it answered, so a
   * subscription it cannot answer for goes to the back of the reconciler's
   * queue instead of starving the rest.
   */
  async touch(gatewaySubscriptionId: string, at: Date): Promise<void> {
    await this.database
      .update(subscriptions)
      .set({ checkedAt: at })
      .where(
        and(
          eq(subscriptions.gatewaySubscriptionId, gatewaySubscriptionId),
          lte(subscriptions.checkedAt, at),
        ),
      );
  }

  async setSession(id: string, sessionId: string): Promise<void> {
    await this.database.update(subscriptions).set({ sessionId }).where(eq(subscriptions.id, id));
  }

  /** The Cashfree call that should have opened it failed: free the member's one open slot. */
  async abandon(id: string): Promise<void> {
    await this.database
      .update(subscriptions)
      .set({ status: 'expired' })
      .where(and(eq(subscriptions.id, id), eq(subscriptions.status, 'pending')));
  }

  /**
   * Writes what Cashfree said, unless a newer answer is already stored.
   *
   * `checkedAt` is when the lookup was asked for: two lookups racing finish in
   * either order, and the older one must not undo the newer. The period end
   * only moves forward from a live answer; cancel keeps the date they paid to.
   */
  async applyState(input: {
    cancelRequestedAt?: Date;
    checkedAt: Date;
    currentPeriodEnd?: Date;
    gatewaySubscriptionId: string;
    status: SubscriptionStatus;
  }): Promise<boolean> {
    const rows = await this.database
      .update(subscriptions)
      .set({
        status: input.status,
        checkedAt: input.checkedAt,
        ...(input.currentPeriodEnd ? { currentPeriodEnd: input.currentPeriodEnd } : {}),
        ...(input.cancelRequestedAt
          ? {
              cancelRequestedAt: sql`coalesce(${subscriptions.cancelRequestedAt}, ${input.cancelRequestedAt})`,
            }
          : {}),
      })
      .where(
        and(
          eq(subscriptions.gatewaySubscriptionId, input.gatewaySubscriptionId),
          lte(subscriptions.checkedAt, input.checkedAt),
        ),
      )
      .returning({ id: subscriptions.id });
    return rows.length > 0;
  }

  /**
   * Staff's view: newest first, at most `limit`. A `pending` row is a checkout
   * somebody started, not a member, so it is left out unless asked for by status.
   */
  async listForAdmin(input: {
    gateway?: Gateway;
    limit: number;
    plan?: Plan;
    query?: string;
    status?: SubscriptionStatus;
  }): Promise<AdminMembershipRow[]> {
    const filters: SQL[] = [
      input.status ? eq(subscriptions.status, input.status) : sql`${subscriptions.status} <> 'pending'`,
    ];
    if (input.gateway) filters.push(eq(subscriptions.gateway, input.gateway));
    if (input.plan) filters.push(eq(subscriptions.plan, input.plan));
    if (input.query) {
      const like = `%${input.query.toLowerCase()}%`;
      filters.push(
        sql`(lower(coalesce(${users.fullName}, '')) like ${like} or ${users.phone} like ${like})`,
      );
    }

    const rows = await this.database
      .select({
        cancelRequestedAt: subscriptions.cancelRequestedAt,
        createdAt: subscriptions.createdAt,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        fullName: users.fullName,
        gateway: subscriptions.gateway,
        id: subscriptions.id,
        phone: users.phone,
        plan: subscriptions.plan,
        pricePaise: subscriptions.pricePaise,
        status: subscriptions.status,
        userId: subscriptions.userId,
      })
      .from(subscriptions)
      .innerJoin(users, eq(users.id, subscriptions.userId))
      .where(and(...filters))
      .orderBy(desc(subscriptions.createdAt), desc(subscriptions.id))
      .limit(input.limit);
    return rows.map((row) => ({
      ...row,
      gateway: row.gateway as Gateway,
      plan: row.plan as Plan,
      status: row.status as SubscriptionStatus,
    }));
  }

  /** How many memberships sit in each store and state: one grouped query, for the totals strip. */
  async countsForAdmin(): Promise<AdminMembershipCount[]> {
    const rows = await this.database
      .select({
        count: sql<number>`count(*)::int`,
        gateway: subscriptions.gateway,
        status: subscriptions.status,
      })
      .from(subscriptions)
      .where(sql`${subscriptions.status} <> 'pending'`)
      .groupBy(subscriptions.gateway, subscriptions.status);
    return rows.map((row) => ({
      count: row.count,
      gateway: row.gateway as Gateway,
      status: row.status as SubscriptionStatus,
    }));
  }

  /** Which of these members hold a paid-up membership right now. One query for a whole page of people. */
  async entitledAmong(userIds: string[], plan: Plan, now: Date): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const rows = await this.database
      .selectDistinct({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(
        and(inArray(subscriptions.userId, userIds), eq(subscriptions.plan, plan), ENTITLED(now)),
      );
    return new Set(rows.map((row) => row.userId));
  }

  /**
   * Memberships Cashfree has not been asked about for a while: a webhook that
   * never arrived. One still being set up or failing is checked soon; a paid
   * up one rarely, so the list does not grow with every member.
   */
  async listStale(input: {
    activeBefore: Date;
    settlingBefore: Date;
    limit: number;
  }): Promise<string[]> {
    const rows = await this.database
      .select({ id: subscriptions.gatewaySubscriptionId })
      .from(subscriptions)
      .where(
        or(
          and(eq(subscriptions.status, 'active'), lt(subscriptions.checkedAt, input.activeBefore)),
          and(
            inArray(subscriptions.status, ['pending', 'on_hold']),
            lt(subscriptions.checkedAt, input.settlingBefore),
          ),
        ),
      )
      .orderBy(subscriptions.checkedAt)
      .limit(input.limit);
    return rows.map((row) => row.id);
  }
}
