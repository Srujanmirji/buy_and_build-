import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  inet,
  jsonb,
  pgSchema,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const identitySchema = pgSchema('identity');

export const userRole = identitySchema.enum('user_role', ['buyer', 'agent', 'admin']);

export const buyerRole = identitySchema.enum('buyer_role', [
  'home_builder',
  'contractor_pro',
  'property_investor',
  'service_seeker',
]);

export const deliverySpeed = identitySchema.enum('delivery_speed', [
  'standard',
  'express',
  'scheduled',
]);

export const applicationStatus = identitySchema.enum('application_status', [
  'not_started',
  'draft',
  'submitted',
  'identity_review',
  'professional_review',
  'more_info_required',
  'approved',
  'rejected',
  'temporarily_suspended',
  'reverification_required',
]);

export const agentType = identitySchema.enum('agent_type', [
  'independent_agent',
  'agency_owner',
  'agency_team_member',
  'property_consultant',
  'developer_representative',
  'builder_representative',
]);

const bytea = customType<{ data: Buffer }>({
  dataType: () => 'bytea',
});

export const users = identitySchema.table(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    phone: text('phone').notNull().unique(),
    phoneVerifiedAt: timestamp('phone_verified_at', { withTimezone: true }),
    email: text('email').unique(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    passwordHash: text('password_hash'),
    role: userRole('role').notNull().default('buyer'),
    fullName: text('full_name'),
    buyerRole: buyerRole('buyer_role'),
    city: text('city'),
    pincode: text('pincode'),
    deliverySpeed: deliverySpeed('delivery_speed').notNull().default('standard'),
    interestedCategories: text('interested_categories')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    gstin: text('gstin'),
    whatsappNotifications: boolean('whatsapp_notifications').notNull().default(true),
    /**
     * When this person last acknowledged a premium price change.
     *
     * On the account rather than in the browser so the notice follows the
     * person: dismissing it on a phone should not mean seeing it again on a
     * laptop. Null means they have never dismissed one.
     */
    premiumNoticeSeenAt: timestamp('premium_notice_seen_at', { withTimezone: true }),
    isOnboarded: boolean('is_onboarded').notNull().default(false),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('users_phone_check', sql`${table.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
    check('users_email_check', sql`${table.email} = lower(${table.email})`),
    check('users_pincode_check', sql`${table.pincode} ~ '^[1-9][0-9]{5}$'`),
    check(
      'users_gstin_check',
      sql`${table.gstin} ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'`,
    ),
  ],
);

export const sessions = identitySchema.table(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: bytea('token_hash').notNull().unique(),
    userAgent: text('user_agent'),
    ipAddress: inet('ip_address'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx')
      .on(table.expiresAt)
      .where(sql`${table.revokedAt} is null`),
  ],
);

export const otpChallenges = identitySchema.table(
  'otp_challenges',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    phone: text('phone').notNull(),
    codeHash: bytea('code_hash').notNull(),
    attempts: smallint('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('otp_challenges_phone_idx').on(table.phone, table.createdAt.desc().nullsFirst()),
  ],
);

/**
 * How often a number has asked for a code, and whether it is locked.
 *
 * The OTP itself is sent by MSG91's widget in the browser, so the server never
 * sees the send — which is exactly why this cannot be counted client-side. A
 * counter in the page resets on refresh, and a locked-out attacker would simply
 * reload.
 *
 * Keyed by phone rather than by IP or session: the thing being protected is a
 * person's number, and the cost of abuse lands on them as unwanted SMS and on
 * the client as spend.
 */
export const otpAttempts = identitySchema.table(
  'otp_attempts',
  {
    phone: text('phone').primaryKey(),
    /** Requests inside the current window. Reset when the window rolls over. */
    requestCount: smallint('request_count').notNull().default(0),
    windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull().defaultNow(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastRequestedAt: timestamp('last_requested_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('otp_attempts_phone_check', sql`${table.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
    check('otp_attempts_request_count_check', sql`${table.requestCount} >= 0`),
    index('otp_attempts_locked_idx').on(table.lockedUntil),
  ],
);

export const agentApplications = identitySchema.table(
  'agent_applications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    referenceNumber: text('reference_number').notNull().unique(),
    agentType: agentType('agent_type').notNull(),
    status: applicationStatus('status').notNull().default('draft'),
    aadhaarLast4: text('aadhaar_last4'),
    panNumber: text('pan_number'),
    primaryCity: text('primary_city'),
    wizardData: jsonb('wizard_data')
      .notNull()
      .default(sql`'{}'::jsonb`),
    reviewerFeedback: text('reviewer_feedback'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('agent_applications_aadhaar_last4_check', sql`${table.aadhaarLast4} ~ '^[0-9]{4}$'`),
    check(
      'agent_applications_pan_number_check',
      sql`${table.panNumber} ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'`,
    ),
    index('agent_applications_status_idx').on(table.status, table.submittedAt.desc().nullsFirst()),
  ],
);

/**
 * Someone applying to sell on the platform.
 *
 * The seven-step wizard has always ended by setting a React state field to
 * "under review" and showing a screen that said so. Nothing was sent
 * anywhere, and a refresh lost the lot — so every seller who filled that form
 * in was told they were being reviewed while their application existed only
 * in a browser tab.
 *
 * Sensitive fields follow the rule agent applications already set: Aadhaar is
 * kept as its last four digits and never in full, and PAN is format-checked
 * and only ever returned as its last four.
 *
 * The bank account number is the same — last four only. Payouts to sellers do
 * not exist yet, so storing a full account number would be holding something
 * valuable that nothing reads. It can be collected when there is something to
 * pay out with.
 */
export const sellerApplications = identitySchema.table(
  'seller_applications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    referenceNumber: text('reference_number').notNull().unique(),
    status: applicationStatus('status').notNull().default('draft'),
    /** Any of materials, properties, services — a seller may do several. */
    sellerTypes: text('seller_types')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    businessName: text('business_name'),
    businessType: text('business_type'),
    gstin: text('gstin'),
    primaryCity: text('primary_city'),
    aadhaarLast4: text('aadhaar_last4'),
    panNumber: text('pan_number'),
    bankAccountLast4: text('bank_account_last4'),
    ifscCode: text('ifsc_code'),
    accountHolderName: text('account_holder_name'),
    /** The rest of the wizard — categories, addresses, delivery areas. */
    wizardData: jsonb('wizard_data')
      .notNull()
      .default(sql`'{}'::jsonb`),
    reviewerFeedback: text('reviewer_feedback'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('seller_applications_aadhaar_last4_check', sql`${table.aadhaarLast4} ~ '^[0-9]{4}$'`),
    check(
      'seller_applications_pan_number_check',
      sql`${table.panNumber} ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'`,
    ),
    check(
      'seller_applications_bank_account_last4_check',
      sql`${table.bankAccountLast4} ~ '^[0-9]{4}$'`,
    ),
    check('seller_applications_ifsc_check', sql`${table.ifscCode} ~ '^[A-Z]{4}0[A-Z0-9]{6}$'`),
    check('seller_applications_gstin_check', sql`length(${table.gstin}) = 15`),
    /**
     * A submitted application must say when. Without this, "submitted" could
     * sit in the queue with no date and sort anywhere.
     */
    check(
      'seller_applications_submitted_has_date',
      sql`${table.status} = 'draft' or ${table.submittedAt} is not null`,
    ),
    index('seller_applications_status_idx').on(
      table.status,
      table.submittedAt.desc().nullsFirst(),
    ),
  ],
);
