import { and, count, desc, eq, isNotNull, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { userBlocks } from '../../blocks/blocks.schema.js';
import { lockActiveAccount } from '../../identity/account-lock.js';
import { users } from '../../identity/identity.schema.js';
import type { Executor } from '../../notifications/notifications.repository.js';
import { buyerRequirements, listings, requirementResponses } from '../estate.schema.js';

/** Buyers' numbers one lister can be given in any 24 hours, so an account cannot collect them in bulk. */
export const SHARED_NUMBERS_PER_DAY = 20;

/** Responses older than this predate the cap and have no claim row; they keep showing the number they were given. */
export const SHARED_NUMBER_CAP_STARTED_AT = new Date('2026-12-18T00:00:00Z');

export type RespondOutcome =
  | { outcome: 'recorded'; sharesPhone: boolean }
  | { outcome: 'gone' }
  | { outcome: 'already_responded' }
  | { outcome: 'over_limit' };

export type ReplyOutcome = 'sent' | 'gone' | 'already_answered' | 'unreachable';

/** The most answers one read sends a responder. */
const ANSWERS_LIMIT = 50;
/** Far above real use: ten can be open at once, and a response is one per lister. */
const MY_REQUIREMENTS_LIMIT = 200;
const RESPONSES_LIMIT = 500;

/** A block between two accounts, made by either of them from anywhere. */
const blockedEitherWay = (first: string, second: string) => sql`exists (
  select 1 from ${userBlocks} b
  where (b.blocker_user_id = ${first} and b.blocked_user_id = ${second})
     or (b.blocker_user_id = ${second} and b.blocked_user_id = ${first})
)`;

/**
 * A block that takes a buyer's answer off the responder's list: any block the
 * buyer made, and any of the responder's but one kind. A `board` block is made
 * on an anonymous post: hiding the answer to another requirement would tell the
 * responder who wrote that post, so it hides only the answer to its own.
 */
const answerBlocked = (responderUserId: string) => sql`exists (
  select 1 from ${userBlocks} b
  where (b.blocker_user_id = estate.buyer_requirements.user_id and b.blocked_user_id = ${responderUserId})
     or (b.blocker_user_id = ${responderUserId} and b.blocked_user_id = estate.buyer_requirements.user_id
         and (b.place <> 'board' or b.post_id = estate.buyer_requirements.id))
)`;

/** One lister's responses and number claims take turns, so two at once cannot both slip under the cap. */
const lockResponder = (tx: Executor, userId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`requirement-responses:${userId}`}, 0))`);

/** One buyer's creates and reopens take turns, so two at once cannot both slip under the open cap. */
const lockOpener = (tx: Executor, userId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`requirements-open:${userId}`}, 0))`);

/**
 * Whether this lister may have this requirement's number, recording it the
 * first time. The record is an audit entry, not the response row: a buyer
 * deleting their requirement deletes its responses, which must not hand the
 * lister their allowance back. Call with the lister's lock held.
 */
async function claimNumber(tx: Executor, userId: string, requirementId: string): Promise<boolean> {
  const { rows } = await tx.execute<{ held: boolean; used: number }>(sql`
    select coalesce(bool_or(subject_id = ${requirementId}), false) as held,
           count(*) filter (where created_at > now() - interval '24 hours')::int as used
    from audit.entries
    where actor_user_id = ${userId} and action = 'requirement.phone_shared'
  `);
  if (rows[0]?.held) return true;
  if ((rows[0]?.used ?? 0) >= SHARED_NUMBERS_PER_DAY) return false;
  await tx.execute(sql`
    insert into audit.entries (actor_user_id, action, subject_type, subject_id)
    values (${userId}, 'requirement.phone_shared', 'buyer_requirement', ${requirementId})
  `);
  return true;
}

export type RequirementRow = typeof buyerRequirements.$inferSelect;
export type RequirementFields = Omit<
  typeof buyerRequirements.$inferInsert,
  'id' | 'userId' | 'status' | 'removedReason' | 'createdAt' | 'updatedAt'
>;

/**
 * Who may browse requirements and respond: an approved agent or builder, or an
 * owner with a live listing a moderator has checked: an unchecked one is
 * typed by the poster and proves nothing. A listing posted as an agent does
 * not count: approving it checks the listing, not the poster. Reads one status column of
 * identity.agent_applications by user id, the same read-only exception
 * listings.repository makes for APPROVED_AGENT; never the phone.
 */
const canRespond = (userId: string) => sql<boolean>`(
  exists (select 1 from identity.agent_applications aa where aa.user_id = ${userId} and aa.status = 'approved')
  or exists (select 1 from estate.listings l where l.posted_by_user_id = ${userId} and l.status = 'published' and l.reviewed_at is not null and l.relationship = 'owner')
)`;

/** A buyer who blocked this lister is not shown to them: the block promises their number stays private. */
const notBlocked = (viewerId: string) => sql`not exists (
  select 1 from ${userBlocks} b
  where b.blocker_user_id = estate.buyer_requirements.user_id and b.blocked_user_id = ${viewerId}
)`;

/**
 * Which kind of block takes a post off this viewer's board. `board_phone` when
 * the viewer has its number or could ask for it by responding, even if the
 * buyer has since stopped sharing it; `board` when they cannot know who wrote it.
 *
 * ponytail: a response from before the cap has no record of the number it was
 * given, so if that post was later switched to in-app it counts as `board`.
 */
const boardPlace = (viewerId: string) => sql<'board' | 'board_phone'>`(case
  when estate.buyer_requirements.contact_preference = 'share_phone' or exists (
    select 1 from audit.entries e
    where e.actor_user_id = ${viewerId} and e.action = 'requirement.phone_shared'
      and e.subject_id = estate.buyer_requirements.id::text
  ) then 'board_phone' else 'board' end)`;

/**
 * A buyer this viewer blocked from the board is left off it. Board blocks only:
 * hiding the post after a named block would tell the viewer who wrote it. And
 * only the post blocked, whatever becomes of it, and others of the same kind:
 * losing a numbered post along with an anonymous one would name the anonymous writer.
 */
const notBoardBlocked = (viewerId: string) => sql`not exists (
  select 1 from ${userBlocks} b
  where b.blocker_user_id = ${viewerId} and b.blocked_user_id = estate.buyer_requirements.user_id
    and (b.post_id = estate.buyer_requirements.id or b.place = ${boardPlace(viewerId)})
)`;

/**
 * A response the buyer still sees: not taken down, and not from someone they
 * blocked from a response. `response` names the response row in the query.
 */
const responseShown = (response: SQL) => sql`(${response}.removed_at is null and not exists (
  select 1 from ${userBlocks} b
  join estate.buyer_requirements asked on asked.user_id = b.blocker_user_id
  where asked.id = ${response}.requirement_id and b.blocked_user_id = ${response}.responder_user_id
    and b.place = 'response'
))`;

/** The responder as the buyer sees them: an approved agent's business name, else "Ramesh K.". */
export const RESPONDER_NAME = sql<string | null>`coalesce(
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  /**
   * Saves a new open requirement, or returns null when the buyer already has
   * `maxOpen` open. Counted and inserted under the buyer's lock.
   */
  async create(userId: string, fields: RequirementFields, maxOpen: number): Promise<RequirementRow | null> {
    return this.database.transaction(async (tx) => {
      await lockOpener(tx, userId);
      const [open] = await tx
        .select({ value: count() })
        .from(buyerRequirements)
        .where(and(eq(buyerRequirements.userId, userId), eq(buyerRequirements.status, 'open')));
      if ((open?.value ?? 0) >= maxOpen) return null;
      const [row] = await tx.insert(buyerRequirements).values({ ...fields, userId }).returning();
      return row!;
    });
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
      .where(
        and(eq(buyerRequirements.id, id), eq(buyerRequirements.status, 'open'), notBlocked(viewerId), notBoardBlocked(viewerId)),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * An open requirement this viewer may report or block: their own, or one the
   * board would show them. With `evenIfBlocked`, one they have since blocked
   * too, so blocking first does not stop a report. Narrower than who may read
   * the board: a moderator without agent or owner standing is left out on
   * purpose, and has Remove instead.
   */
  async findPostSeen(id: string, viewerId: string, { evenIfBlocked }: { evenIfBlocked: boolean }) {
    if (!UUID.test(id)) return null;
    const [row] = await this.database
      .select({
        id: buyerRequirements.id,
        userId: buyerRequirements.userId,
        city: buyerRequirements.city,
        localities: buyerRequirements.localities,
        note: buyerRequirements.note,
        place: boardPlace(viewerId),
      })
      .from(buyerRequirements)
      .where(
        and(
          eq(buyerRequirements.id, id),
          eq(buyerRequirements.status, 'open'),
          notBlocked(viewerId),
          evenIfBlocked ? undefined : notBoardBlocked(viewerId),
          sql`(${buyerRequirements.userId} = ${viewerId} or ${canRespond(viewerId)})`,
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** A response to one of this buyer's requirements, unless it was taken down. */
  async findReceivedResponse(id: string, buyerUserId: string) {
    if (!UUID.test(id)) return null;
    const [row] = await this.database
      .select({
        id: requirementResponses.id,
        responderUserId: requirementResponses.responderUserId,
        responderName: RESPONDER_NAME,
        message: requirementResponses.message,
      })
      .from(requirementResponses)
      .innerJoin(buyerRequirements, eq(buyerRequirements.id, requirementResponses.requirementId))
      .where(
        and(
          eq(requirementResponses.id, id),
          eq(buyerRequirements.userId, buyerUserId),
          isNull(requirementResponses.removedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * The buyer's answer to this responder's own response, to report or block
   * them by. Whatever the requirement's status, and whatever is blocked: the
   * words were sent.
   */
  async findAnswer(responseId: string, responderUserId: string) {
    if (!UUID.test(responseId)) return null;
    const [row] = await this.database
      .select({
        id: requirementResponses.id,
        buyerUserId: buyerRequirements.userId,
        buyerName: users.fullName,
        message: requirementResponses.replyMessage,
      })
      .from(requirementResponses)
      .innerJoin(buyerRequirements, eq(buyerRequirements.id, requirementResponses.requirementId))
      .innerJoin(users, eq(users.id, buyerRequirements.userId))
      .where(
        and(
          eq(requirementResponses.id, responseId),
          eq(requirementResponses.responderUserId, responderUserId),
          isNotNull(requirementResponses.repliedAt),
          isNull(requirementResponses.removedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** The buyer's newest requirements, or the one named by `id` however old. */
  async listMine(userId: string, id?: string) {
    return this.database
      .select({
        requirement: buyerRequirements,
        responseCount: sql<number>`(select count(*)::int from ${requirementResponses} r
          where r.requirement_id = ${REQUIREMENT_ID} and ${responseShown(sql.raw('r'))})`,
      })
      .from(buyerRequirements)
      .where(and(eq(buyerRequirements.userId, userId), id ? eq(buyerRequirements.id, id) : undefined))
      .orderBy(desc(buyerRequirements.createdAt))
      .limit(MY_REQUIREMENTS_LIMIT);
  }

  /**
   * Changes the buyer's own requirement; null when it is gone or removed.
   * Reopening one counts the buyer's other open requirements under their
   * lock and answers 'over_limit' at `maxOpen`.
   */
  async update(
    id: string,
    userId: string,
    patch: Partial<RequirementFields> & { status?: 'open' | 'closed' },
    maxOpen: number,
  ): Promise<RequirementRow | null | 'over_limit'> {
    return this.database.transaction(async (tx) => {
      if (patch.status === 'open') {
        await lockOpener(tx, userId);
        const [open] = await tx
          .select({ value: count() })
          .from(buyerRequirements)
          .where(
            and(eq(buyerRequirements.userId, userId), eq(buyerRequirements.status, 'open'), ne(buyerRequirements.id, id)),
          );
        if ((open?.value ?? 0) >= maxOpen) return 'over_limit';
      }
      const [row] = await tx
        .update(buyerRequirements)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(buyerRequirements.id, id), eq(buyerRequirements.userId, userId), sql`${buyerRequirements.status} <> 'removed'`))
        .returning();
      return row ?? null;
    });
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

  /** Other people's open requirements, newest first, with whether this viewer already responded. */
  async browse(viewerId: string, filters: BrowseFilters) {
    const where: SQL[] = [
      eq(buyerRequirements.status, 'open'),
      // Nobody can respond to, report or block their own.
      ne(buyerRequirements.userId, viewerId),
      notBlocked(viewerId),
      notBoardBlocked(viewerId),
    ];
    if (filters.city) where.push(sql`lower(${buyerRequirements.city}) = lower(${filters.city})`);
    if (filters.intent) where.push(eq(buyerRequirements.intent, filters.intent));
    if (filters.propertyType) where.push(sql`${filters.propertyType} = any(${buyerRequirements.propertyTypes})`);
    const condition = and(...where);

    const [rows, [total]] = await Promise.all([
      this.database
        .select({
          requirement: buyerRequirements,
          // In the page's own query, not one lookup per row. The service decides whether it is shown.
          buyerPhone: sql<string | null>`(
            select u.phone from identity.users u
            where u.id = estate.buyer_requirements.user_id
              and estate.buyer_requirements.contact_preference = 'share_phone'
          )`,
          hasResponded: sql<boolean>`exists (
            select 1 from ${requirementResponses} r
            where r.requirement_id = ${REQUIREMENT_ID} and r.responder_user_id = ${viewerId}
          )`,
          mayShowNumber: sql<boolean>`exists (
            select 1 from ${requirementResponses} r
            where r.requirement_id = ${REQUIREMENT_ID} and r.responder_user_id = ${viewerId}
              and (
                r.created_at < ${SHARED_NUMBER_CAP_STARTED_AT.toISOString()}::timestamptz
                or exists (
                  select 1 from audit.entries e
                  where e.actor_user_id = ${viewerId} and e.action = 'requirement.phone_shared'
                    and e.subject_id = ${REQUIREMENT_ID}::text
                )
              )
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
   * Records a response, unless this responder already answered or the buyer
   * shares their number and the responder has had their day's numbers. The
   * buyer's notification is written in the same transaction.
   *
   * Both accounts are locked before the requirement, the order their deletion
   * uses, so neither deadlocks and nothing is written for an account that is gone.
   */
  async respond(
    input: { requirementId: string; responderUserId: string; listingId: string | null; message: string },
    alsoInTransaction?: (tx: Executor) => Promise<unknown>,
  ): Promise<RespondOutcome> {
    return this.database.transaction(async (tx) => {
      await lockResponder(tx, input.responderUserId);
      const [post] = await tx
        .select({ buyerUserId: buyerRequirements.userId })
        .from(buyerRequirements)
        .where(eq(buyerRequirements.id, input.requirementId));
      if (!post) return { outcome: 'gone' };
      for (const userId of [post.buyerUserId, input.responderUserId]) {
        if (!(await lockActiveAccount(tx, userId))) return { outcome: 'gone' };
      }
      const [requirement] = await tx
        .select({ contactPreference: buyerRequirements.contactPreference })
        .from(buyerRequirements)
        .where(and(eq(buyerRequirements.id, input.requirementId), eq(buyerRequirements.status, 'open')))
        // A take-down waits for this answer, or this answer finds the post gone.
        .for('share');
      if (!requirement) return { outcome: 'gone' };
      const [existing] = await tx
        .select({ id: requirementResponses.id })
        .from(requirementResponses)
        .where(
          and(
            eq(requirementResponses.requirementId, input.requirementId),
            eq(requirementResponses.responderUserId, input.responderUserId),
          ),
        );
      if (existing) return { outcome: 'already_responded' };

      const sharesPhone = requirement.contactPreference === 'share_phone';
      if (sharesPhone && !(await claimNumber(tx, input.responderUserId, input.requirementId))) {
        return { outcome: 'over_limit' };
      }
      await tx.insert(requirementResponses).values(input);
      await alsoInTransaction?.(tx);
      return { outcome: 'recorded', sharesPhone };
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
        repliedAt: requirementResponses.repliedAt,
        replyMessage: requirementResponses.replyMessage,
      })
      .from(requirementResponses)
      .leftJoin(listings, eq(listings.id, requirementResponses.listingId))
      .where(
        and(
          eq(requirementResponses.requirementId, requirementId),
          responseShown(sql.raw('"estate"."requirement_responses"')),
        ),
      )
      .orderBy(desc(requirementResponses.createdAt))
      .limit(RESPONSES_LIMIT);
  }

  /**
   * Saves the buyer's one answer to a response on their own requirement, and
   * tells the responder in the same transaction. Accounts are locked in the
   * order `respond` uses.
   *
   * 'gone' covers everything the buyer cannot see. 'unreachable' is a block
   * between the two, made anywhere, or a disabled responder: they are not sent
   * a number they asked not to hear from, or could not read.
   *
   * The number is not counted against SHARED_NUMBERS_PER_DAY: that cap stops
   * listers collecting numbers, and here the buyer chose the person.
   */
  async reply(
    input: { requirementId: string; responseId: string; buyerUserId: string; message: string | null },
    alsoInTransaction?: (tx: Executor, to: { responderUserId: string; city: string }) => Promise<unknown>,
  ): Promise<ReplyOutcome> {
    const onTheirs = and(
      eq(requirementResponses.id, input.responseId),
      eq(requirementResponses.requirementId, input.requirementId),
      eq(buyerRequirements.userId, input.buyerUserId),
      ne(buyerRequirements.status, 'removed'),
    );
    return this.database.transaction(async (tx) => {
      const [found] = await tx
        .select({ responderUserId: requirementResponses.responderUserId })
        .from(requirementResponses)
        .innerJoin(buyerRequirements, eq(buyerRequirements.id, requirementResponses.requirementId))
        .where(onTheirs);
      if (!found) return 'gone';
      const { responderUserId } = found;
      if (!(await lockActiveAccount(tx, input.buyerUserId))) return 'gone';
      const responderIsActive = await lockActiveAccount(tx, responderUserId);
      // The requirement first, the order its deletion cascades in; a take-down waits, or is found here.
      const [requirement] = await tx
        .select({ city: buyerRequirements.city })
        .from(buyerRequirements)
        .where(and(eq(buyerRequirements.id, input.requirementId), ne(buyerRequirements.status, 'removed')))
        .for('share');
      if (!requirement) return 'gone';
      // Two answers at once: the second waits here and reads the first's.
      const [response] = await tx
        .select({ repliedAt: requirementResponses.repliedAt })
        .from(requirementResponses)
        .where(
          and(
            eq(requirementResponses.id, input.responseId),
            responseShown(sql.raw('"estate"."requirement_responses"')),
          ),
        )
        .for('update');
      if (!response) return 'gone';
      if (response.repliedAt) return 'already_answered';
      const { rows } = await tx.execute<{ blocked: boolean }>(
        sql`select ${blockedEitherWay(input.buyerUserId, responderUserId)} as blocked`,
      );
      if (!responderIsActive || rows[0]?.blocked) return 'unreachable';
      await tx
        .update(requirementResponses)
        .set({ repliedAt: new Date(), replyMessage: input.message })
        .where(eq(requirementResponses.id, input.responseId));
      await alsoInTransaction?.(tx, { responderUserId, city: requirement.city });
      return 'sent';
    });
  }

  /**
   * The buyers who answered this responder, newest first, with each buyer's
   * name and number: the one read that carries them. Left out once staff take
   * the requirement or the response down, the buyer's account is disabled, or
   * a block between the two says so (`answerBlocked`).
   */
  async listAnswers(responderUserId: string) {
    return this.database
      .select({
        responseId: requirementResponses.id,
        requirementId: buyerRequirements.id,
        city: buyerRequirements.city,
        intent: buyerRequirements.intent,
        propertyTypes: buyerRequirements.propertyTypes,
        buyerName: users.fullName,
        buyerPhone: users.phone,
        message: requirementResponses.replyMessage,
        repliedAt: requirementResponses.repliedAt,
      })
      .from(requirementResponses)
      .innerJoin(buyerRequirements, eq(buyerRequirements.id, requirementResponses.requirementId))
      .innerJoin(users, eq(users.id, buyerRequirements.userId))
      .where(
        and(
          eq(requirementResponses.responderUserId, responderUserId),
          isNotNull(requirementResponses.repliedAt),
          isNull(requirementResponses.removedAt),
          ne(buyerRequirements.status, 'removed'),
          isNull(users.disabledAt),
          sql`not ${answerBlocked(responderUserId)}`,
        ),
      )
      .orderBy(desc(requirementResponses.repliedAt))
      .limit(ANSWERS_LIMIT);
  }
}
