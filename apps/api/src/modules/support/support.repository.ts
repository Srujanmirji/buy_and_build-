import type { Executor } from '../notifications/notifications.repository.js';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { lockActiveAccount } from '../identity/account-lock.js';
import { users } from '../identity/identity.schema.js';
import { tickets } from './support.schema.js';

export interface NewTicket {
  ticketCode: string;
  userId: string | null;
  name: string;
  email: string;
  phone: string | null;
  category: string;
  priority: 'standard' | 'urgent';
  message: string;
}

export class SupportRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async create(input: NewTicket) {
    const [row] = await this.database.insert(tickets).values(input).returning({
      ticketCode: tickets.ticketCode,
      status: tickets.status,
      createdAt: tickets.createdAt,
    });

    return row;
  }

  /**
   * How many this address has opened since a given moment.
   *
   * The endpoint is public — it has to be, since the person who most needs
   * support is often the one who cannot sign in — so this is what stands
   * between it and a script.
   */
  async countRecentByEmail(email: string, since: Date): Promise<number> {
    const [row] = await this.database
      .select({ value: sql<number>`count(*)::int` })
      .from(tickets)
      .where(and(eq(tickets.email, email), gte(tickets.createdAt, since)));

    return row?.value ?? 0;
  }

  /** One customer's own tickets, newest first; nothing that names staff or the row. */
  async listForUser(userId: string, limit = 50) {
    return this.database
      .select({
        ticketCode: tickets.ticketCode,
        category: tickets.category,
        message: tickets.message,
        status: tickets.status,
        responseNote: tickets.responseNote,
        answerShared: tickets.answerShared,
        respondedAt: tickets.respondedAt,
        createdAt: tickets.createdAt,
      })
      .from(tickets)
      .where(eq(tickets.userId, userId))
      .orderBy(desc(tickets.createdAt))
      .limit(limit);
  }

  /**
   * What the desk shows: everyone still waiting, then what was handled lately.
   * The page filters this one list, so an open ticket must never lose its place
   * to one already answered.
   */
  async listForReview(limit = 100) {
    const isOpen = sql`${tickets.status} = 'open'`;
    return this.database
      .select({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
        name: tickets.name,
        email: tickets.email,
        phone: tickets.phone,
        category: tickets.category,
        priority: tickets.priority,
        message: tickets.message,
        status: tickets.status,
        responseNote: tickets.responseNote,
        respondedAt: tickets.respondedAt,
        createdAt: tickets.createdAt,
        accountPhone: users.phone,
      })
      .from(tickets)
      .leftJoin(users, eq(users.id, tickets.userId))
      // Of those waiting, urgent first, then oldest — someone waiting longest
      // should not be buried under everyone who wrote in this morning. Handled
      // ones tie on both, and the latest reply comes first.
      .orderBy(
        desc(isOpen),
        desc(sql`${isOpen} and ${tickets.priority} = 'urgent'`),
        sql`case when ${isOpen} then ${tickets.createdAt} end`,
        desc(tickets.respondedAt),
      )
      .limit(limit);
  }

  async respond(
    input: {
      id: string;
      status: 'answered' | 'closed';
      responseNote: string | null;
      respondedBy: string;
    },
    /** Runs in this transaction once the response is recorded. */
    alsoInTransaction?: (
      tx: Executor,
      responded: { userId: string | null; ticketCode: string; status: string },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      // The author's account before the ticket, the order its deletion takes
      // them in. Once deleted, the ticket names nobody to tell.
      const [ticket] = await tx
        .select({ userId: tickets.userId })
        .from(tickets)
        .where(eq(tickets.id, input.id));
      if (ticket?.userId) await lockActiveAccount(tx, ticket.userId);

      const [row] = await tx
        .update(tickets)
        .set({
          status: input.status,
          responseNote: input.responseNote,
          answerShared: input.status === 'answered',
          respondedBy: input.respondedBy,
          respondedAt: new Date(),
        })
        .where(eq(tickets.id, input.id))
        .returning({
          id: tickets.id,
          ticketCode: tickets.ticketCode,
          status: tickets.status,
          responseNote: tickets.responseNote,
          userId: tickets.userId,
        });

      if (row === undefined) return null;
      if (alsoInTransaction) await alsoInTransaction(tx, row);

      // The account id was only for the notification; the admin response
      // keeps the shape it always had.
      const { userId: _userId, ...responded } = row;
      return responded;
    });
  }
}
