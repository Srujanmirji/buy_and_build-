import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgSchema,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { pincodes } from '../geo/geo.schema.js';
import { users } from '../identity/identity.schema.js';
import { reportReasonCheck } from '../reports/report-reasons.js';

export const tradesSchema = pgSchema('trades');

export const serviceCategories = tradesSchema.table('service_categories', { slug: text('slug').primaryKey(), name: text('name').notNull(), group: text('group_name').notNull(), isActive: boolean('is_active').notNull().default(true) });

export const listingStatus = tradesSchema.enum('listing_status', [
  'draft',
  'pending_review',
  'under_review',
  'published',
  'changes_required',
  'paused',
  'unavailable',
  'rejected',
  'expired',
  'archived',
]);

export const providers = tradesSchema.table(
  'providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingCode: text('listing_code').notNull().unique(),
    postedByUserId: uuid('posted_by_user_id')
      .notNull()
      .references(() => users.id),
    status: listingStatus('status').notNull().default('draft'),
    businessName: text('business_name').notNull(),
    category: text('category').notNull().references(() => serviceCategories.slug),
    /**
     * Other sub-services in the same niche the business also does, by category
     * slug. The search finds the listing under each of them as well as under
     * its own category. An array cannot carry a foreign key, so the service
     * checks each one is an active category before saving.
     */
    alsoCategories: text('also_categories')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    about: text('about').notNull().default(''),
    locality: text('locality').notNull(),
    city: text('city').notNull(),
    pincode: text('pincode').references(() => pincodes.pincode),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    experienceYears: smallint('experience_years').notNull().default(0),
    projectsCompleted: integer('projects_completed').notNull().default(0),
    ratingSum: integer('rating_sum').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    isVerified: boolean('is_verified').notNull().default(false),
    referralCode: text('referral_code'),
    reviewerFeedback: text('reviewer_feedback'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    /**
     * When the owner last edited it. Not `updatedAt`: a trigger stamps that on
     * every update, reviews and pauses included, so it can't say "edited".
     */
    editedAt: timestamp('edited_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('providers_latitude_check', sql`${table.latitude} between -90 and 90`),
    check('providers_longitude_check', sql`${table.longitude} between -180 and 180`),
    check('providers_experience_years_check', sql`${table.experienceYears} >= 0`),
    check('providers_projects_completed_check', sql`${table.projectsCompleted} >= 0`),
    check('providers_rating_sum_check', sql`${table.ratingSum} >= 0`),
    check('providers_rating_count_check', sql`${table.ratingCount} >= 0`),
    check(
      'providers_also_categories_check',
      sql`cardinality(${table.alsoCategories}) <= 10`,
    ),
    index('providers_also_categories_idx').using('gin', table.alsoCategories),
    index('providers_browse_idx')
      .on(table.city, table.category, table.publishedAt.desc().nullsFirst())
      .where(sql`${table.status} = 'published'`),
    index('providers_posted_by_idx').on(table.postedByUserId, table.updatedAt.desc().nullsFirst()),
    index('providers_coords_idx').on(table.latitude, table.longitude),
  ],
);

/**
 * A customer saying "I'm interested" in a business. One row per customer and
 * business: showing interest again updates the service and the time, so the
 * count is people, not taps.
 */
export const providerInterests = tradesSchema.table(
  'provider_interests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    service: text('service').notNull(),
    area: text('area'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('provider_interests_provider_user_unique').on(table.providerId, table.userId),
    index('provider_interests_provider_created_idx').on(table.providerId, table.createdAt.desc()),
    index('provider_interests_user_created_idx').on(table.userId, table.createdAt.desc()),
    check('provider_interests_service_check', sql`char_length(${table.service}) between 2 and 80`),
    check(
      'provider_interests_area_check',
      sql`${table.area} is null or char_length(${table.area}) between 2 and 80`,
    ),
  ],
);

/**
 * Someone reporting a service business as wrong, not genuine or abusive. The
 * business is never told who. Staff resolve it in the Abuse Queue, where taking
 * it down pauses the listing with the reason as its feedback.
 */
export const providerReports = tradesSchema.table(
  'provider_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id, { onDelete: 'cascade' }),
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
    check('provider_reports_reason_check', reportReasonCheck),
    check('provider_reports_note_check', sql`length(${table.note}) <= 500`),
    check('provider_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'actioned')`),
    check('provider_reports_resolved_together', sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`),
    // One open report per person per provider: reporting again changes nothing.
    uniqueIndex('provider_reports_one_open_per_person_idx')
      .on(table.providerId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null`),
    // The Abuse Queue reads only open reports.
    index('provider_reports_open_idx').on(table.createdAt).where(sql`${table.resolvedAt} is null`),
  ],
);
/**
 * The evidence behind a business's Verified badge: one row per business and
 * kind of check (see verification/verification-rules.ts). The owner sends a
 * reference and a file; our team approves or rejects it with a note.
 * `providers.is_verified` stays the stored badge, recomputed in the same
 * transaction as every change here, so no read path changes.
 *
 * No Aadhaar: identity is a PAN card, and the kinds below are the only ones.
 */
export const providerVerificationChecks = tradesSchema.table(
  'provider_verification_checks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    /**
     * The number as sent, for every kind but identity. An identity check's PAN
     * is sealed instead (identity-numbers.ts), with its last four for showing;
     * `reference` holds a PAN only on rows from before sealing, until
     * scripts/seal-identity-numbers.ts has run.
     */
    reference: text('reference'),
    referenceEnc: text('reference_enc'),
    referenceLast4: text('reference_last4'),
    storageKey: text('storage_key').notNull(),
    fileName: text('file_name').notNull(),
    status: text('status').notNull().default('pending'),
    reviewerNote: text('reviewer_note'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'provider_verification_checks_kind_check',
      sql`${table.kind} in ('identity', 'gstin', 'trade_licence', 'coa')`,
    ),
    check(
      'provider_verification_checks_status_check',
      sql`${table.status} in ('pending', 'approved', 'rejected')`,
    ),
    check('provider_verification_checks_reference_check', sql`length(${table.reference}) between 3 and 40`),
    check(
      'provider_verification_checks_has_reference_check',
      sql`${table.reference} is not null or ${table.referenceEnc} is not null`,
    ),
    check(
      'provider_verification_checks_reference_last4_check',
      sql`${table.referenceLast4} ~ '^[0-9]{3}[A-Z]$'`,
    ),
    check(
      'provider_verification_checks_sealed_whole_check',
      sql`(${table.referenceEnc} is null) = (${table.referenceLast4} is null)`,
    ),
    // A rejection always tells the owner why.
    check(
      'provider_verification_checks_rejected_note_check',
      sql`${table.status} <> 'rejected' or coalesce(length(${table.reviewerNote}), 0) >= 10`,
    ),
    uniqueIndex('provider_verification_checks_one_per_kind_idx').on(table.providerId, table.kind),
  ],
);
