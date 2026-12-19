import { and, count, desc, eq, gte, inArray, ne, notInArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { users } from '../identity/identity.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { startOfMonth } from '../../platform/time/month.js';
import { contactReveals, enquiries } from './reveals.schema.js';

export type SubjectType = 'listing' | 'provider' | 'project';
export type LeadStatus = (typeof contactReveals.ownerStatus.enumValues)[number];

/** The codes whose leads belong to one owner, per subject type. */
export type OwnedCodes = Record<SubjectType, string[]>;

export type EnquiryOutcome = { ok: true } | { ok: false; reason: 'already_sent' | 'daily_limit' };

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
        secondaryPhone: contactReveals.secondaryPhone,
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
        and(
          eq(contactReveals.userId, userId),
          eq(contactReveals.isFree, false),
          gte(contactReveals.revealedAt, startOfMonth(now)),
        ),
      );

    return row?.used ?? 0;
  }

  async findExisting(userId: string, subjectType: SubjectType, subjectCode: string) {
    const [row] = await this.database
      .select({
        phone: contactReveals.phone,
        secondaryPhone: contactReveals.secondaryPhone,
        revealedAt: contactReveals.revealedAt,
      })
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
    /** A listing's second number, disclosed in the same row under the same lock. */
    secondaryPhone?: string | null;
    monthlyQuota: number;
    /** The owner holds the owner plan: recorded, but neither counted nor limited by the allowance. */
    isFree?: boolean;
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
            eq(contactReveals.isFree, false),
            gte(contactReveals.revealedAt, startOfMonth(input.now)),
          ),
        );

      const used = counted?.used ?? 0;
      if (!input.isFree && used >= input.monthlyQuota) return { ok: false as const, used };

      await tx.insert(contactReveals).values({
        userId: input.userId,
        subjectType: input.subjectType,
        subjectCode: input.subjectCode,
        subjectName: input.subjectName,
        phone: input.phone,
        secondaryPhone: input.secondaryPhone ?? null,
        isFree: input.isFree ?? false,
        // The button said so before it was pressed.
        sharedWithOwner: true,
      });
      await input.onSpent?.(tx);

      return { ok: true as const, used: input.isFree ? used : used + 1 };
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
  async countReceived(ownerUserId: string, owned: OwnedCodes, hiddenBuyers: string[]) {
    const ownsSubject = aboutOwned(owned);
    if (ownsSubject === undefined) return [];

    return this.database
      .select({
        subjectType: contactReveals.subjectType,
        subjectCode: contactReveals.subjectCode,
        count: count(),
      })
      .from(contactReveals)
      .where(and(ne(contactReveals.userId, ownerUserId), ownsSubject, notFrom(contactReveals, hiddenBuyers)))
      .groupBy(contactReveals.subjectType, contactReveals.subjectCode);
  }

  async listReceived(ownerUserId: string, owned: OwnedCodes, hiddenBuyers: string[], limit = 50) {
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
          notFrom(contactReveals, hiddenBuyers),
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
    hiddenBuyers: string[],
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
          notFrom(contactReveals, hiddenBuyers),
        ),
      )
      .returning({ id: contactReveals.id });

    return updated.length > 0;
  }

  // --- enquiries --------------------------------------------------------------

  /**
   * Records one enquiry, unless this buyer already asked about this subject or
   * has sent `dailyCap` since `since`.
   *
   * Like `spend`, the check and the insert share a transaction behind a lock on
   * the buyer's row, so two quick submissions cannot both slip under the cap.
   */
  async sendEnquiry(input: {
    userId: string;
    subjectType: SubjectType;
    subjectCode: string;
    subjectName: string;
    message: string;
    dailyCap: number;
    since: Date;
    /** Runs in this transaction once the enquiry is recorded: the builder's notification. */
    onSent?: (tx: Executor) => Promise<unknown>;
  }): Promise<EnquiryOutcome> {
    return this.database.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, input.userId)).for('update').limit(1);

      const [existing] = await tx
        .select({ id: enquiries.id })
        .from(enquiries)
        .where(
          and(
            eq(enquiries.userId, input.userId),
            eq(enquiries.subjectType, input.subjectType),
            eq(enquiries.subjectCode, input.subjectCode),
          ),
        )
        .limit(1);
      if (existing) return { ok: false as const, reason: 'already_sent' as const };

      const [counted] = await tx
        .select({ sent: sql<number>`count(*)::int` })
        .from(enquiries)
        .where(and(eq(enquiries.userId, input.userId), gte(enquiries.createdAt, input.since)));
      if ((counted?.sent ?? 0) >= input.dailyCap) return { ok: false as const, reason: 'daily_limit' as const };

      await tx.insert(enquiries).values({
        userId: input.userId,
        subjectType: input.subjectType,
        subjectCode: input.subjectCode,
        subjectName: input.subjectName,
        message: input.message,
      });
      await input.onSent?.(tx);
      return { ok: true as const };
    });
  }

  /** Enquiries about what this owner posts now, newest first, with the buyer's name and number. */
  async listReceivedEnquiries(ownerUserId: string, owned: OwnedCodes, hiddenBuyers: string[], limit = 50) {
    const ownsSubject = aboutOwned(owned, enquiries);
    if (ownsSubject === undefined) return [];

    return this.database
      .select({
        id: enquiries.id,
        subjectType: enquiries.subjectType,
        subjectCode: enquiries.subjectCode,
        subjectName: enquiries.subjectName,
        buyerName: users.fullName,
        buyerPhone: users.phone,
        createdAt: enquiries.createdAt,
        message: enquiries.message,
        status: enquiries.ownerStatus,
        note: enquiries.ownerNote,
      })
      .from(enquiries)
      .innerJoin(users, eq(users.id, enquiries.userId))
      .where(and(ne(enquiries.userId, ownerUserId), ownsSubject, notFrom(enquiries, hiddenBuyers)))
      .orderBy(desc(enquiries.createdAt))
      .limit(limit);
  }

  /** As `setReceivedStatus`, for an enquiry. False when it is not one this owner can see. */
  async setEnquiryStatus(
    ownerUserId: string,
    owned: OwnedCodes,
    hiddenBuyers: string[],
    enquiryId: string,
    change: { status?: LeadStatus; note?: string | null },
  ): Promise<boolean> {
    const ownsSubject = aboutOwned(owned, enquiries);
    if (ownsSubject === undefined) return false;

    const updated = await this.database
      .update(enquiries)
      .set({
        ...(change.status === undefined ? {} : { ownerStatus: change.status }),
        ...(change.note === undefined ? {} : { ownerNote: change.note }),
      })
      .where(
        and(
          eq(enquiries.id, enquiryId),
          ne(enquiries.userId, ownerUserId),
          ownsSubject,
          notFrom(enquiries, hiddenBuyers),
        ),
      )
      .returning({ id: enquiries.id });

    return updated.length > 0;
  }

  /**
   * The buyer behind one of this owner's leads, with the name the owner was
   * shown, or null when it is not their lead. Blocked buyers are included:
   * blocking them again is the same block.
   */
  async findLeadBuyer(ownerUserId: string, owned: OwnedCodes, leadId: string) {
    const ownsReveal = aboutOwned(owned);
    const ownsEnquiry = aboutOwned(owned, enquiries);
    if (ownsReveal === undefined || ownsEnquiry === undefined) return null;

    const [reveal] = await this.database
      .select({ userId: contactReveals.userId, name: users.fullName })
      .from(contactReveals)
      .innerJoin(users, eq(users.id, contactReveals.userId))
      .where(
        and(
          eq(contactReveals.id, leadId),
          eq(contactReveals.sharedWithOwner, true),
          ne(contactReveals.userId, ownerUserId),
          ownsReveal,
        ),
      )
      .limit(1);
    if (reveal) return reveal;

    const [enquiry] = await this.database
      .select({ userId: enquiries.userId, name: users.fullName })
      .from(enquiries)
      .innerJoin(users, eq(users.id, enquiries.userId))
      .where(and(eq(enquiries.id, leadId), ne(enquiries.userId, ownerUserId), ownsEnquiry))
      .limit(1);
    return enquiry ?? null;
  }
}

/** Leads from anyone but the buyers this owner has blocked. Undefined (no filter) when there are none. */
function notFrom(table: typeof contactReveals | typeof enquiries, hiddenBuyers: string[]) {
  return hiddenBuyers.length === 0 ? undefined : notInArray(table.userId, hiddenBuyers);
}

/**
 * Leads (reveals or enquiries) about anything in `owned`. Undefined when it is empty, because `or()`
 * of nothing would match every row, so callers must treat that as "no leads".
 */
function aboutOwned(owned: OwnedCodes, table: typeof contactReveals | typeof enquiries = contactReveals) {
  return or(
    ...(Object.entries(owned) as [SubjectType, string[]][])
      .filter(([, codes]) => codes.length > 0)
      .map(([type, codes]) => and(eq(table.subjectType, type), inArray(table.subjectCode, codes))),
  );
}
