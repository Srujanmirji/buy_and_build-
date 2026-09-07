import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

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

  async listForReview(limit = 100) {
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
      // Urgent first, then oldest — someone waiting longest should not be
      // buried under everyone who wrote in this morning.
      .orderBy(desc(tickets.priority), tickets.createdAt)
      .limit(limit);
  }

  async respond(input: {
    id: string;
    status: 'answered' | 'closed';
    responseNote: string | null;
    respondedBy: string;
  }) {
    const [row] = await this.database
      .update(tickets)
      .set({
        status: input.status,
        responseNote: input.responseNote,
        respondedBy: input.respondedBy,
        respondedAt: new Date(),
      })
      .where(eq(tickets.id, input.id))
      .returning({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
        status: tickets.status,
        responseNote: tickets.responseNote,
      });

    return row ?? null;
  }
}
