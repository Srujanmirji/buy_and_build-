import { sql } from 'drizzle-orm';
import { boolean, check, index, pgSchema, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const revealsSchema = pgSchema('reveals');

export const revealSubject = revealsSchema.enum('reveal_subject', ['listing', 'provider', 'project']);

/** Where the owner says they are with a lead. Theirs alone; the buyer never sees it. */
export const leadStatus = revealsSchema.enum('lead_status', ['new', 'called', 'visit_done', 'not_interested']);

/**
 * Who has been given whose phone number.
 *
 * Every listing and provider card carried a "Reveal Contact Number" button
 * with nothing behind it. The homepage answered by inventing a number and
 * showing it as a verified owner's contact; everywhere else the button did
 * nothing at all.
 *
 * This is the record of a real disclosure, so it is written before the number
 * is sent, never after. It is also what the monthly allowance is counted from,
 * which is why the unique constraint matters: opening the same listing twice
 * is one reveal, not two, and must not cost a second.
 */
export const contactReveals = revealsSchema.table(
  'contact_reveals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    subjectType: revealSubject('subject_type').notNull(),
    /** The listing or provider's public code, which is what the client knows. */
    subjectCode: text('subject_code').notNull(),
    /**
     * What was disclosed, as it was at the time — both of them.
     *
     * The name is stored rather than joined so the history stays readable
     * after a listing is renamed or taken down, and because a record of a
     * disclosure should say what was disclosed, not what it later became.
     */
    subjectName: text('subject_name').notNull().default(''),
    phone: text('phone').notNull(),
    revealedAt: timestamp('revealed_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * Whether the owner may see who asked: this person's name and number.
     *
     * True only for reveals made after the button said so. Everyone who
     * revealed before that was never told, so their rows stay false and their
     * number stays with us.
     */
    sharedWithOwner: boolean('shared_with_owner').notNull().default(false),
    /** The owner's follow-up on this lead. Only meaningful when shared with them. */
    ownerStatus: leadStatus('owner_status').notNull().default('new'),
    /** The owner's own note on this lead ("call after 6pm"). Theirs alone, like the status. */
    ownerNote: text('owner_note'),
  },
  (table) => [
    unique('contact_reveals_once_per_subject').on(
      table.userId,
      table.subjectType,
      table.subjectCode,
    ),
    index('contact_reveals_by_user_idx').on(table.userId, table.revealedAt.desc()),
    // An owner's leads: every reveal of one listing, newest first.
    index('contact_reveals_by_subject_idx').on(
      table.subjectType,
      table.subjectCode,
      table.revealedAt.desc(),
    ),
    check('contact_reveals_phone_check', sql`${table.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
  ],
);
