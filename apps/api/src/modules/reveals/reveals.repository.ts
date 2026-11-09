import { and, count, desc, eq, gte, inArray, ne, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { users } from '../identity/identity.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { startOfMonth } from '../../platform/time/month.js';
import { contactReveals } from './reveals.schema.js';

export type SubjectType = 'listing' | 'provider' | 'project';
export type LeadStatus = (typeof contactReveals.ownerStatus.enumValues)[number];

/** The codes whose leads belong to one owner, per subject type. */
export type OwnedCodes = Record<SubjectType, string[]>;

export class RevealsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * The number that gets revealed: the poster's own phone.
   *
   * Which listing or provider, and who posted it, comes from estate and trades;
   * reveals only ever reads the phone, and only for a published subject.
   */
  async findPhone(userId: string): Promise<string | null> {
    const [row] = await this.database
      .select({ phone: users.phone })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row?.phone ?? null;
  }

  /** What this person has already been given, newest first. */
  async listForUser(userId: string, limit = 50) {
    return this.database
      .select({
        id: contactReveals.id,
        subjectType: contactReveals.subjectType,
        subjectCode: contactReveals.subjectCode,
        subjectName: contactReveals.subjectName,
        phone: contactReveals.phone,
        revealedAt: contactReveals.revealedAt,
      })
      .from(contactReveals)
      .where(eq(contactReveals.userId, userId))
      .orderBy(desc(contactReveals.revealedAt))
      .limit(limit);
  }

  async countThisMonth(userId: string, now: Date): Promise<number> {
    const [row] = await this.database
      .select({ used: sql<number>`count(*)::int` })
      .from(contactReveals)
      .where(
        and(eq(contactReveals.userId, userId), gte(contactReveals.revealedAt, startOfMonth(now))),
      );

    return row?.used ?? 0;
  }

  async findExisting(userId: string, subjectType: SubjectType, subjectCode: string) {
    const [row] = await this.database
      .select({ phone: contactReveals.phone, revealedAt: contactReveals.revealedAt })
      .from(contactReveals)
      .where(
        and(
          eq(contactReveals.userId, userId),
          eq(contactReveals.subjectType, subjectType),
          eq(contactReveals.subjectCode, subjectCode),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * Spends one of this month's reveals, or reports that there are none left.
   *
   * The count and the insert have to happen together. Checked outside a
   * transaction, two requests arriving at once would both read "4 used" and
   * both be allowed, and the allowance would be one larger than it says.
   *
   * The user row is locked first so those two requests queue behind each other
   * rather than racing. It serialises one person's reveals, not everyone's.
   */
  async spend(input: {
    userId: string;
    subjectType: SubjectType;
    subjectCode: string;
    subjectName: string;
    phone: string;
    monthlyQuota: number;
    now: Date;
    /** Runs in this transaction once the reveal is recorded: the owner's notification. */
    onSpent?: (tx: Executor) => Promise<unknown>;
  }): Promise<{ ok: true; used: number } | { ok: false; used: number }> {
    return this.database.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, input.userId))
        .for('update')
        .limit(1);

      const [counted] = await tx
        .select({ used: sql<number>`count(*)::int` })
        .from(contactReveals)
        .where(
          and(
            eq(contactReveals.userId, input.userId),
            gte(contactReveals.revealedAt, startOfMonth(input.now)),
          ),
        );

      const used = counted?.used ?? 0;
      if (used >= input.monthlyQuota) return { ok: false as const, used };

      await tx.insert(contactReveals).values({
        userId: input.userId,
        subjectType: input.subjectType,
        subjectCode: input.subjectCode,
        subjectName: input.subjectName,
        phone: input.phone,
        // The button said so before it was pressed.
        sharedWithOwner: true,
      });
      await input.onSpent?.(tx);

      return { ok: true as const, used: used + 1 };
    });
  }

  /**
   * Who asked for this owner's number, newest first: the other half of a reveal.
   *
   * Only reveals the buyer agreed to share, and never the owner revealing
   * their own listing. `owned` is what the owner posts now, so a listing that
   * changes hands shows its new owner the leads from then on.
   */
  /**
   * How many other people asked for the number on each of an owner's
   * subjects. Every reveal counts, shared or not: a number names nobody.
   */
  async countReceived(ownerUserId: string, owned: OwnedCodes) {
    const ownsSubject = aboutOwned(owned);
    if (ownsSubject === undefined) return [];

    return this.database
      .select({
        subjectType: contactReveals.subjectType,
        subjectCode: contactReveals.subjectCode,
        count: count(),
      })
      .from(contactReveals)
      .where(and(ne(contactReveals.userId, ownerUserId), ownsSubject))
      .groupBy(contactReveals.subjectType, contactReveals.subjectCode);
  }

  async listReceived(ownerUserId: string, owned: OwnedCodes, limit = 50) {
    const ownsSubject = aboutOwned(owned);
    if (ownsSubject === undefined) return [];

    return this.database
      .select({
        id: contactReveals.id,
        subjectType: contactReveals.subjectType,
        subjectCode: contactReveals.subjectCode,
        subjectName: contactReveals.subjectName,
        buyerName: users.fullName,
        buyerPhone: users.phone,
        revealedAt: contactReveals.revealedAt,
        status: contactReveals.ownerStatus,
        note: contactReveals.ownerNote,
      })
      .from(contactReveals)
      .innerJoin(users, eq(users.id, contactReveals.userId))
      .where(
        and(
          eq(contactReveals.sharedWithOwner, true),
          ne(contactReveals.userId, ownerUserId),
          ownsSubject,
        ),
      )
      .orderBy(desc(contactReveals.revealedAt))
      .limit(limit);
  }

  /**
   * Sets the owner's status or note on one lead, if it is one they can see: shared
   * with them, on something they post now, and not their own reveal. False
   * when it is not, which the caller answers the same as a lead that does not
   * exist.
   */
  async setReceivedStatus(
    ownerUserId: string,
    owned: OwnedCodes,
    revealId: string,
    change: { status?: LeadStatus; note?: string | null },
  ): Promise<boolean> {
    const ownsSubject = aboutOwned(owned);
    if (ownsSubject === undefined) return false;

    const updated = await this.database
      .update(contactReveals)
      .set({
        ...(change.status === undefined ? {} : { ownerStatus: change.status }),
        ...(change.note === undefined ? {} : { ownerNote: change.note }),
      })
      .where(
        and(
          eq(contactReveals.id, revealId),
          eq(contactReveals.sharedWithOwner, true),
          ne(contactReveals.userId, ownerUserId),
          ownsSubject,
        ),
      )
      .returning({ id: contactReveals.id });

    return updated.length > 0;
  }
}

/**
 * Reveals of anything in `owned`. Undefined when it is empty, because `or()`
 * of nothing would match every row, so callers must treat that as "no leads".
 */
function aboutOwned(owned: OwnedCodes) {
  return or(
    ...(Object.entries(owned) as [SubjectType, string[]][])
      .filter(([, codes]) => codes.length > 0)
      .map(([type, codes]) =>
        and(eq(contactReveals.subjectType, type), inArray(contactReveals.subjectCode, codes)),
      ),
  );
}
