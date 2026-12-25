import { sql } from 'drizzle-orm';
import { boolean, check, index, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const supportSchema = pgSchema('support');

export const ticketStatus = supportSchema.enum('ticket_status', ['open', 'answered', 'closed']);

export const ticketPriority = supportSchema.enum('ticket_priority', ['standard', 'urgent']);

/**
 * A person asking for help.
 *
 * The support form waited 600ms, invented a reference like #TICKET-483920,
 * showed a success screen, and threw the message away. Somebody with a payment
 * problem filled it in, was given a number, and waited for a reply that could
 * not come, because nothing was ever written down.
 *
 * `userId` is nullable on purpose: the person who most needs support is often
 * the one who cannot sign in. A ticket from a signed-out visitor is still a
 * ticket, which is why the contact details are stored on the row rather than
 * read from an account.
 */
export const tickets = supportSchema.table(
  'tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketCode: text('ticket_code').notNull().unique(),
    /** Null when a signed-out visitor asked. */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    category: text('category').notNull(),
    priority: ticketPriority('priority').notNull().default('standard'),
    message: text('message').notNull(),
    status: ticketStatus('status').notNull().default('open'),
    /** What an admin replied, and who. */
    responseNote: text('response_note'),
    /** Whether the note was written for the customer to read; older notes were for the team. */
    answerShared: boolean('answer_shared').notNull().default(false),
    respondedBy: uuid('responded_by').references(() => users.id),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('tickets_email_check', sql`${table.email} = lower(${table.email}) and ${table.email} like '%@%'`),
    check('tickets_name_check', sql`length(btrim(${table.name})) between 1 and 120`),
    check('tickets_message_check', sql`length(btrim(${table.message})) between 10 and 4000`),
    /**
     * A ticket that has been answered must say what was said. Without this,
     * "answered" can mean nothing was written and the person is still waiting.
     */
    check(
      'tickets_answered_has_note',
      sql`${table.status} <> 'answered' or ${table.responseNote} is not null`,
    ),
    index('tickets_queue_idx').on(table.status, table.createdAt.desc()),
    index('tickets_by_user_idx').on(table.userId, table.createdAt.desc()),
  ],
);
