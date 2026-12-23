import { sql } from 'drizzle-orm';
import { boolean, check, index, pgSchema, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';
import { reportReasonCheck } from '../reports/report-reasons.js';

export const revealsSchema = pgSchema('reveals');

export const revealSubject = revealsSchema.enum('reveal_subject', ['listing', 'provider', 'project']);

/** Where the owner says they are with a lead. Theirs alone; the buyer never sees it. */
export const leadStatus = revealsSchema.enum('lead_status', ['new', 'called', 'visit_planned', 'closed']);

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
    /** The listing's second number as disclosed at the time; null when it had none. Never on projects or providers. */
    secondaryPhone: text('secondary_phone'),
    revealedAt: timestamp('revealed_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * Whether the owner may see who asked: this person's name and number.
     *
     * True only for reveals made after the button said so. Everyone who
     * revealed before that was never told, so their rows stay false and their
     * number stays with us.
     */
    sharedWithOwner: boolean('shared_with_owner').notNull().default(false),
    /**
     * Given free because the owner holds the owner plan. Not counted against
     * the viewer's monthly allowance, which is counted from the rest.
     */
    isFree: boolean('is_free').notNull().default(false),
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

/**
 * A buyer's written enquiry about a project, sent to the builder's team.
 *
 * The other half of a reveal: nothing of the builder's is disclosed, and the
 * buyer's name and number go to the builder, who calls back. So it costs no
 * reveal. The buyer's details are read from their account when the builder
 * looks, never copied here.
 *
 * One per buyer per project: asking again is the same lead, and the builder
 * already has their number.
 */
export const enquiries = revealsSchema.table(
  'enquiries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    subjectType: revealSubject('subject_type').notNull(),
    subjectCode: text('subject_code').notNull(),
    /** As it was named when asked, for the same reason as on a reveal. */
    subjectName: text('subject_name').notNull().default(''),
    message: text('message').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    ownerStatus: leadStatus('owner_status').notNull().default('new'),
    ownerNote: text('owner_note'),
  },
  (table) => [
    unique('enquiries_once_per_subject').on(table.userId, table.subjectType, table.subjectCode),
    // The daily cap counts one buyer's recent enquiries.
    index('enquiries_by_user_idx').on(table.userId, table.createdAt.desc()),
    index('enquiries_by_subject_idx').on(table.subjectType, table.subjectCode, table.createdAt.desc()),
    check('enquiries_message_check', sql`char_length(${table.message}) between 10 and 1000`),
  ],
);

/**
 * An owner reporting one of their leads: a reveal or an enquiry, so exactly one
 * of the two. The same rules as page reports.
 */
export const leadReports = revealsSchema.table(
  'lead_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    revealId: uuid('reveal_id').references(() => contactReveals.id, { onDelete: 'cascade' }),
    enquiryId: uuid('enquiry_id').references(() => enquiries.id, { onDelete: 'cascade' }),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolution: text('resolution'),
  },
  (table) => [
    check('lead_reports_one_subject', sql`num_nonnulls(${table.revealId}, ${table.enquiryId}) = 1`),
    check('lead_reports_reason_check', reportReasonCheck),
    check('lead_reports_note_check', sql`length(${table.note}) <= 500`),
    check('lead_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'actioned')`),
    check('lead_reports_resolved_together', sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`),
    uniqueIndex('lead_reports_one_open_per_person_reveal_idx')
      .on(table.revealId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null and ${table.revealId} is not null`),
    uniqueIndex('lead_reports_one_open_per_person_enquiry_idx')
      .on(table.enquiryId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null and ${table.enquiryId} is not null`),
    index('lead_reports_open_idx').on(table.createdAt).where(sql`${table.resolvedAt} is null`),
  ],
);
