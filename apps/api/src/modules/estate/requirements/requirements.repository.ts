import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { userBlocks } from '../../blocks/blocks.schema.js';
import type { Executor } from '../../notifications/notifications.repository.js';
import { buyerRequirements, listings, requirementResponses } from '../estate.schema.js';

export type RequirementRow = typeof buyerRequirements.$inferSelect;
export type RequirementFields = Omit<
  typeof buyerRequirements.$inferInsert,
  'id' | 'userId' | 'status' | 'removedReason' | 'createdAt' | 'updatedAt'
>;

/**
 * Who may browse requirements and respond: an approved agent or builder, or an
 * owner with a live listing. Reads one status column of
 * identity.agent_applications by user id, the same read-only exception
 * listings.repository makes for APPROVED_AGENT; never the phone.
 */
const canRespond = (userId: string) => sql<boolean>`(
  exists (select 1 from identity.agent_applications aa where aa.user_id = ${userId} and aa.status = 'approved')
  or exists (select 1 from estate.listings l where l.posted_by_user_id = ${userId} and l.status = 'published')
)`;

/** A buyer who blocked this lister is not shown to them: the block promises their number stays private. */
const notBlocked = (viewerId: string) => sql`not exists (
  select 1 from ${userBlocks} b
  where b.blocker_user_id = estate.buyer_requirements.user_id and b.blocked_user_id = ${viewerId}
)`;

/** The responder as the buyer sees them: an approved agent's business name, else "Ramesh K.". */
const RESPONDER_NAME = sql<string | null>`coalesce(
  (
    select nullif(trim(aa.wizard_data -> 'professional' ->> 'publicDisplayName'), '')
    from identity.agent_applications aa
    where aa.user_id = ${requirementResponses.responderUserId} and aa.status = 'approved'
  ),
  (
    select nullif(trim(
      split_part(trim(u.full_name), ' ', 1) ||
      coalesce(' ' || nullif(upper(left(regexp_replace(trim(u.full_name), '^\\S+\\s*', ''), 1)), '') || '.', '')
    ), '')
    from identity.users u
    where u.id = ${requirementResponses.responderUserId}
  )
)`;

const IS_AGENT = sql<boolean>`exists (
  select 1 from identity.agent_applications aa
  where aa.user_id = ${requirementResponses.responderUserId} and aa.status = 'approved'
)`;

/** Qualified: inside a subquery over responses, a bare "id" would mean the response's own. */
const REQUIREMENT_ID = sql.raw('"buyer_requirements"."id"');

export interface BrowseFilters {
  city?: string;
  intent?: 'buy' | 'rent';
  propertyType?: string;
  limit: number;
  offset: number;
}

export class RequirementsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async canRespond(userId: string): Promise<boolean> {
    const result = await this.database.execute<{ ok: boolean }>(sql`select ${canRespond(userId)} as ok`);
    return Boolean(result.rows[0]?.ok);
  }

  async countOpen(userId: string): Promise<number> {
    const [row] = await this.database
      .select({ value: count() })
      .from(buyerRequirements)
      .where(and(eq(buyerRequirements.userId, userId), eq(buyerRequirements.status, 'open')));
    return row?.value ?? 0;
  }

  async create(userId: string, fields: RequirementFields): Promise<RequirementRow> {
    const [row] = await this.database.insert(buyerRequirements).values({ ...fields, userId }).returning();
    return row!;
  }

  async findOwned(id: string, userId: string): Promise<RequirementRow | null> {
    const [row] = await this.database
      .select()
      .from(buyerRequirements)
      .where(and(eq(buyerRequirements.id, id), eq(buyerRequirements.userId, userId)))
      .limit(1);
    return row ?? null;
  }

  async findOpen(id: string, viewerId: string): Promise<RequirementRow | null> {
    const [row] = await this.database
      .select()
      .from(buyerRequirements)
      .where(and(eq(buyerRequirements.id, id), eq(buyerRequirements.status, 'open'), notBlocked(viewerId)))
      .limit(1);
    return row ?? null;
  }

  async listMine(userId: string) {
    return this.database
      .select({
        requirement: buyerRequirements,
        responseCount: sql<number>`(select count(*)::int from ${requirementResponses} r where r.requirement_id = ${REQUIREMENT_ID})`,
      })
      .from(buyerRequirements)
      .where(eq(buyerRequirements.userId, userId))
      .orderBy(desc(buyerRequirements.createdAt));
  }

  async update(id: string, userId: string, patch: Partial<RequirementFields> & { status?: 'open' | 'closed' }) {
    const [row] = await this.database
      .update(buyerRequirements)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(buyerRequirements.id, id), eq(buyerRequirements.userId, userId), sql`${buyerRequirements.status} <> 'removed'`))
      .returning();
    return row ?? null;
  }

  async deleteOwned(id: string, userId: string): Promise<boolean> {
    const rows = await this.database
      .delete(buyerRequirements)
      .where(and(eq(buyerRequirements.id, id), eq(buyerRequirements.userId, userId)))
      .returning({ id: buyerRequirements.id });
    return rows.length > 0;
  }

  async remove(id: string, reason: string) {
    const [row] = await this.database
      .update(buyerRequirements)
      .set({ status: 'removed', removedReason: reason, updatedAt: new Date() })
      .where(eq(buyerRequirements.id, id))
      .returning({ id: buyerRequirements.id, userId: buyerRequirements.userId });
    return row ?? null;
  }

  /** Open requirements, newest first, with whether this viewer already responded. */
  async browse(viewerId: string, filters: BrowseFilters) {
    const where: SQL[] = [eq(buyerRequirements.status, 'open'), notBlocked(viewerId)];
    if (filters.city) where.push(sql`lower(${buyerRequirements.city}) = lower(${filters.city})`);
    if (filters.intent) where.push(eq(buyerRequirements.intent, filters.intent));
    if (filters.propertyType) where.push(sql`${filters.propertyType} = any(${buyerRequirements.propertyTypes})`);
    const condition = and(...where);

    const [rows, [total]] = await Promise.all([
      this.database
        .select({
          requirement: buyerRequirements,
          hasResponded: sql<boolean>`exists (
            select 1 from ${requirementResponses} r
            where r.requirement_id = ${REQUIREMENT_ID} and r.responder_user_id = ${viewerId}
          )`,
        })
        .from(buyerRequirements)
        .where(condition)
        .orderBy(desc(buyerRequirements.updatedAt))
        .limit(filters.limit)
        .offset(filters.offset),
      this.database.select({ value: count() }).from(buyerRequirements).where(condition),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  /** The responder's own live listing with this code, or null. */
  async findOwnLiveListing(listingCode: string, userId: string): Promise<string | null> {
    const [row] = await this.database
      .select({ id: listings.id })
      .from(listings)
      .where(
        and(eq(listings.listingCode, listingCode), eq(listings.postedByUserId, userId), eq(listings.status, 'published')),
      )
      .limit(1);
    return row?.id ?? null;
  }

  /**
   * Records a response; null when this responder already answered. The
   * buyer's notification is written in the same transaction.
   */
  async respond(
    input: { requirementId: string; responderUserId: string; listingId: string | null; message: string },
    alsoInTransaction?: (tx: Executor) => Promise<unknown>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .insert(requirementResponses)
        .values(input)
        .onConflictDoNothing()
        .returning({ id: requirementResponses.id });
      if (!row) return null;
      await alsoInTransaction?.(tx);
      return row;
    });
  }

  async listResponses(requirementId: string) {
    return this.database
      .select({
        id: requirementResponses.id,
        responderName: RESPONDER_NAME,
        isAgent: IS_AGENT,
        listingCode: listings.listingCode,
        message: requirementResponses.message,
        createdAt: requirementResponses.createdAt,
      })
      .from(requirementResponses)
      .leftJoin(listings, eq(listings.id, requirementResponses.listingId))
      .where(eq(requirementResponses.requirementId, requirementId))
      .orderBy(desc(requirementResponses.createdAt));
  }
}
