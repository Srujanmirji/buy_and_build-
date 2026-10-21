import { and, desc, eq, gte, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { listings } from '../estate/estate.schema.js';
import { users } from '../identity/identity.schema.js';
import { providers } from '../trades/trades.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { startOfMonth } from '../../platform/time/month.js';
import { contactReveals } from './reveals.schema.js';

export type SubjectType = 'listing' | 'provider';

export interface RevealSubject {
  code: string;
  name: string;
  phone: string;
  /** Who posted it: the person told when somebody asks for their number. */
  ownerUserId: string;
}

export class RevealsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * The published listing behind a code, and its poster's phone.
   *
   * Only published listings: a draft, a rejected one or one taken down is not
   * something whose owner agreed to be contacted about.
   */
  async findListingSubject(listingCode: string): Promise<RevealSubject | null> {
    const [row] = await this.database
      .select({
        code: listings.listingCode,
        name: listings.title,
        phone: users.phone,
        ownerUserId: listings.postedByUserId,
      })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.postedByUserId))
      .where(and(eq(listings.listingCode, listingCode), eq(listings.status, 'published')))
      .limit(1);

    return row ?? null;
  }

  async findProviderSubject(listingCode: string): Promise<RevealSubject | null> {
    const [row] = await this.database
      .select({
        code: providers.listingCode,
        name: providers.businessName,
        phone: users.phone,
        ownerUserId: providers.postedByUserId,
      })
      .from(providers)
      .innerJoin(users, eq(users.id, providers.postedByUserId))
      .where(and(eq(providers.listingCode, listingCode), eq(providers.status, 'published')))
      .limit(1);

    return row ?? null;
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
   * their own listing. Matched on the subject's current owner, so a listing
   * that changes hands shows its new owner the leads from then on.
   */
  async listReceived(ownerUserId: string, limit = 50) {
    const ownsSubject = sql`(
      (${contactReveals.subjectType} = 'listing' and exists (
        select 1 from ${listings}
        where ${listings.listingCode} = ${contactReveals.subjectCode}
          and ${listings.postedByUserId} = ${ownerUserId}
      ))
      or (${contactReveals.subjectType} = 'provider' and exists (
        select 1 from ${providers}
        where ${providers.listingCode} = ${contactReveals.subjectCode}
          and ${providers.postedByUserId} = ${ownerUserId}
      ))
    )`;

    return this.database
      .select({
        id: contactReveals.id,
        subjectType: contactReveals.subjectType,
        subjectCode: contactReveals.subjectCode,
        subjectName: contactReveals.subjectName,
        buyerName: users.fullName,
        buyerPhone: users.phone,
        revealedAt: contactReveals.revealedAt,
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
}
