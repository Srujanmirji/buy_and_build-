import { sql } from 'drizzle-orm';
import { index, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const auditSchema = pgSchema('audit');

/**
 * Who did what, in the admin console.
 *
 * Real money decisions are made through that console — settling a withdrawal,
 * changing the withdrawal threshold, approving a listing that pays an agent
 * ₹400, blocking an agent from redeeming. None of it was recorded, so the
 * answer to "who paid this out, and when" was nobody knows.
 *
 * Append-only, enforced by a trigger, for the same reason the referral ledger
 * is: a log that can be edited by the people it records is not a log. A
 * correction is a new entry, not a rewrite of an old one.
 *
 * The actor is a user id rather than a name, because names change and this has
 * to still mean something in a year.
 */
export const auditEntries = auditSchema.table(
  'entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id),
    /** A stable verb, e.g. withdrawal.settled — searchable and greppable. */
    action: text('action').notNull(),
    /** What it happened to: a withdrawal id, a listing code, an agent code. */
    subjectType: text('subject_type').notNull(),
    subjectId: text('subject_id').notNull(),
    /**
     * The details that matter for that action — an amount, a decision, a
     * threshold before and after. Deliberately free-form: pinning a column per
     * action would mean a migration every time someone logs something new, and
     * a log that is inconvenient to write is a log that does not get written.
     */
    detail: jsonb('detail').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_entries_recent_idx').on(table.createdAt.desc()),
    index('audit_entries_subject_idx').on(table.subjectType, table.subjectId),
    index('audit_entries_actor_idx').on(table.actorUserId, table.createdAt.desc()),
  ],
);
