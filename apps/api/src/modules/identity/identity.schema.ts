import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  inet,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import { reportReasonCheck } from '../reports/report-reasons.js';

export const identitySchema = pgSchema('identity');

/**
 * `driver`, not `agent`.
 *
 * The client calls his delivery staff "delivery agents", but `agent` is already
 * spent here on *referral agents* — the people earning ₹400 per approved
 * property listing, with codes like BNBLIVE1. Reusing the word would make every
 * later sentence about agents ambiguous, including the ones about paying them.
 * `driver` is also the more accurate word for somebody moving a tonne of steel.
 */
export const STAFF_ROLE_VALUES = [
  'head_admin',
  'finance',
  'moderator',
  'verifier',
  'catalogue_ops',
  'support',
] as const;

export type StaffRoleValue = (typeof STAFF_ROLE_VALUES)[number];

export const userRole = identitySchema.enum('user_role', [
  'buyer',
  'agent',
  'admin',
  'driver',
  'verifier',
]);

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

/**
 * A seller is active or it is not. There is no draft: a seller row only exists
 * because an application was approved, and the application carries its own
 * history of how it got there.
 */
export const sellerStatus = identitySchema.enum('seller_status', ['active', 'suspended']);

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
    /** House, street and area: the rest of the address the pincode does not say. */
    addressLine: text('address_line'),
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
    /**
     * Marketplace block, distinct from `disabled_at`. A blocked account can
     * still sign in to view past invoices and contact support, but cannot post
     * listings, reveal phone numbers, place orders or request withdrawals.
     * Subgroups (moderator, support) may block; only head_admin may disable.
     */
    blockedAt: timestamp('blocked_at', { withTimezone: true }),
    blockedReason: text('blocked_reason'),
    blockedBy: uuid('blocked_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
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
    check(
      'users_blocked_pair_check',
      sql`(${table.blockedAt} is null) = (${table.blockedReason} is null)`,
    ),
    check(
      'users_blocked_reason_check',
      sql`${table.blockedReason} is null or char_length(btrim(${table.blockedReason})) between 3 and 500`,
    ),
  ],
);

/**
 * Multi-level console roles granted to internal staff.
 *
 * Kept in its own table rather than extending `user_role` so one employee can
 * hold multiple department roles (e.g. `verifier` + `moderator`), and every
 * grant records who granted it and when.
 */
export const staffRoles = identitySchema.table(
  'staff_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    staffRole: text('staff_role').$type<StaffRoleValue>().notNull(),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.staffRole] }),
    check(
      'staff_roles_role_check',
      sql`${table.staffRole} in ('head_admin', 'finance', 'moderator', 'verifier', 'catalogue_ops', 'support')`,
    ),
    index('staff_roles_role_idx').on(table.staffRole),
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
    /** When this session last proved the account's current number, to change it. Cleared by the change. */
    phoneConfirmedAt: timestamp('phone_confirmed_at', { withTimezone: true }),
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
    /** Sends inside the current day, so the hourly limit cannot be repeated all day. */
    dayRequestCount: smallint('day_request_count').notNull().default(0),
    dayStartedAt: timestamp('day_started_at', { withTimezone: true }).notNull().defaultNow(),
    /** -1 while wrong codes have the number locked. The codes are counted in `otp_challenges`. */
    failedCodeCount: smallint('failed_code_count').notNull().default(0),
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
    // From before PANs were sealed; never written now. Sealed by
    // scripts/seal-identity-numbers.ts, then dropped once production is empty.
    panNumber: text('pan_number'),
    /** The PAN, sealed (identity-numbers.ts), and its last four for showing. */
    panEnc: text('pan_enc'),
    panLast4: text('pan_last4'),
    primaryCity: text('primary_city'),
    wizardData: jsonb('wizard_data')
      .notNull()
      .default(sql`'{}'::jsonb`),
    reviewerFeedback: text('reviewer_feedback'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    /**
     * The Buy N Build Verified Agent designation, granted by staff on top of
     * approval, with the reason they wrote. It shows only while the
     * application stays approved; null is not designated.
     */
    bnbVerifiedAt: timestamp('bnb_verified_at', { withTimezone: true }),
    bnbVerifiedBy: uuid('bnb_verified_by').references(() => users.id),
    bnbVerifiedReason: text('bnb_verified_reason'),
    /**
     * The agent's own RERA registration, optional (C18). Verified means staff
     * found the number on the state RERA register, as for projects; a changed
     * number is not verified until they look again.
     */
    reraNumber: text('rera_number'),
    reraState: text('rera_state'),
    reraVerifiedAt: timestamp('rera_verified_at', { withTimezone: true }),
    reraVerifiedBy: uuid('rera_verified_by').references(() => users.id),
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
    check('agent_applications_pan_last4_check', sql`${table.panLast4} ~ '^[0-9]{3}[A-Z]$'`),
    check(
      'agent_applications_pan_sealed_whole_check',
      sql`(${table.panEnc} is null) = (${table.panLast4} is null)`,
    ),
    check('agent_applications_rera_number_check', sql`${table.reraNumber} ~ '^[A-Z0-9/-]{1,60}$'`),
    check('agent_applications_rera_state_check', sql`char_length(${table.reraState}) between 1 and 60`),
    check('agent_applications_rera_state_needed_check', sql`${table.reraNumber} is null or ${table.reraState} is not null`),
    check(
      'agent_applications_rera_verified_check',
      sql`${table.reraVerifiedAt} is null or (${table.reraNumber} is not null and ${table.reraVerifiedBy} is not null)`,
    ),
    index('agent_applications_status_idx').on(table.status, table.submittedAt.desc().nullsFirst()),
  ],
);

/**
 * A person's identity, confirmed with DigiLocker eKYC. One row per user,
 * written only after a check passes, so no row means not verified.
 *
 * Never the Aadhaar number or a document (DECISIONS.md, "No raw Aadhaar
 * storage"): the name DigiLocker returned, the last four digits, whether the
 * PAN matched, and DigiLocker's own reference for the check.
 */
export const identityVerifications = identitySchema.table(
  'identity_verifications',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('digilocker'),
    verifiedName: text('verified_name').notNull(),
    aadhaarLast4: text('aadhaar_last4').notNull(),
    panConfirmed: boolean('pan_confirmed').notNull().default(false),
    providerReference: text('provider_reference').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('identity_verifications_aadhaar_last4_check', sql`${table.aadhaarLast4} ~ '^[0-9]{4}$'`),
    check('identity_verifications_provider_check', sql`${table.provider} in ('digilocker')`),
  ],
);

/**
 * The scans on an agent application, one per kind.
 *
 * The same shape and limits as seller documents, and stored in the same `kyc`
 * folder. Kept as its own table so a foreign key can say which application a
 * file belongs to, rather than a nullable pair of columns.
 */
export const agentApplicationDocuments = identitySchema.table(
  'agent_application_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => agentApplications.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    /** Opaque outside the storage module — see apps/api/src/platform/storage. */
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    /** Shown to the reviewer, never used to build a path. */
    originalName: text('original_name').notNull(),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'agent_application_documents_kind_check',
      sql`${table.kind} in ('aadhaar','pan','address_proof','rera_certificate','authorization_letter')`,
    ),
    check('agent_application_documents_size_check', sql`${table.sizeBytes} between 1 and 8388608`),
    uniqueIndex('agent_application_documents_one_per_kind').on(table.applicationId, table.kind),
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
    // From before PANs were sealed; never written now (see agent_applications).
    panNumber: text('pan_number'),
    panEnc: text('pan_enc'),
    panLast4: text('pan_last4'),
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
    check('seller_applications_pan_last4_check', sql`${table.panLast4} ~ '^[0-9]{3}[A-Z]$'`),
    check(
      'seller_applications_pan_sealed_whole_check',
      sql`(${table.panEnc} is null) = (${table.panLast4} is null)`,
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

/**
 * The scans behind an application: Aadhaar, PAN, GST certificate, a cancelled
 * cheque.
 *
 * Not columns on the application, because there are several, they arrive one at
 * a time, and each carries its own size and type. A row per document also means
 * removing one is a delete rather than nulling a column and hoping the file on
 * disk goes with it.
 *
 * The bytes are not here. `storageKey` points into the storage module and this
 * table holds only what an admin needs to decide whether to open it. An Aadhaar
 * card in a `bytea` column is a database backup that has to be treated like an
 * identity document forever.
 *
 * One document per kind per application, so uploading a second PAN card
 * replaces the first rather than leaving a reviewer to guess which is current.
 */
export const sellerApplicationDocuments = identitySchema.table(
  'seller_application_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => sellerApplications.id, { onDelete: 'cascade' }),
    /** Which of the wizard's asks this answers. */
    kind: text('kind').notNull(),
    /** Opaque outside the storage module — see apps/api/src/platform/storage. */
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    /**
     * What the file was called on the applicant's machine. Shown to the
     * reviewer, never used to build a path — the storage key is generated.
     */
    originalName: text('original_name').notNull(),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'seller_application_documents_kind_check',
      sql`${table.kind} in ('aadhaar','pan','address_proof','gst_certificate','business_proof','bank_proof')`,
    ),
    check('seller_application_documents_size_check', sql`${table.sizeBytes} between 1 and 8388608`),
    uniqueIndex('seller_application_documents_one_per_kind').on(table.applicationId, table.kind),
  ],
);

/**
 * A seller, as opposed to an application to become one.
 *
 * This is what approval grants. Before it existed, approving an application
 * changed a status and nothing else — any signed-in account could already post
 * a property or a business, so there was nothing for approval to give. A seller
 * row is the thing that may register the pincodes it serves and put materials
 * up for sale; nobody without one can.
 *
 * One per account. A person selling cement and renting flats is one seller with
 * one commission rate, not two accounts.
 */
export const sellers = identitySchema.table(
  'sellers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'restrict' }),
    /**
     * The application this came from, kept so a seller can always be traced
     * back to the documents and the admin who approved them.
     */
    applicationId: uuid('application_id')
      .notNull()
      .references(() => sellerApplications.id, { onDelete: 'restrict' }),
    businessName: text('business_name').notNull(),
    gstin: text('gstin'),
    status: sellerStatus('status').notNull().default('active'),
    /**
     * The platform's cut, in basis points — 250 is 2.5%.
     *
     * Null until an admin sets it, and deliberately not defaulted: a rate
     * invented in a schema file is a number that quietly bills real people. A
     * seller with no rate may exist and may register pincodes, but cannot sell,
     * because there would be no answer to what the platform kept.
     */
    commissionBp: smallint('commission_bp'),
    /**
     * What this seller charges to deliver, and what he delivers free above.
     *
     * On the seller rather than on each offer, because an order carries one
     * seller and must therefore have one delivery charge. Terms per product
     * would let a basket of two of his own products disagree with itself, and
     * something would have to pick — which is the kind of silent choice that
     * ends up on somebody's invoice.
     *
     * Null means the platform's own `geo.delivery_rates` still applies. Free
     * delivery is zero, which is a different answer from having no terms.
     */
    deliveryFeePaise: bigint('delivery_fee_paise', { mode: 'bigint' }),
    freeAbovePaise: bigint('free_above_paise', { mode: 'bigint' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'sellers_delivery_fee_check',
      sql`${table.deliveryFeePaise} is null or ${table.deliveryFeePaise} >= 0`,
    ),
    check(
      'sellers_free_above_check',
      sql`${table.freeAbovePaise} is null or ${table.freeAbovePaise} > 0`,
    ),
    // A rate over 100% would pay the platform more than the customer paid.
    check(
      'sellers_commission_bp_check',
      sql`${table.commissionBp} is null or ${table.commissionBp} between 0 and 10000`,
    ),
    check('sellers_gstin_check', sql`${table.gstin} is null or length(${table.gstin}) = 15`),
    index('sellers_status_idx').on(table.status),
  ],
);

/**
 * Where a seller can deliver.
 *
 * The buyer's location decides what they see, and this is the other half of
 * that: a seller registers the pincodes he can serve, and a materials search
 * from a pincode returns only sellers listed against it. Several sellers may
 * serve the same pincode — it is not exclusive.
 */
export const sellerPincodes = identitySchema.table(
  'seller_pincodes',
  {
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
    pincode: text('pincode').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.sellerId, table.pincode] }),
    check('seller_pincodes_pincode_check', sql`${table.pincode} ~ '^[1-9][0-9]{5}$'`),
    // Every materials browse starts here: which sellers serve this pincode.
    index('seller_pincodes_pincode_idx').on(table.pincode),
  ],
);

/**
 * Someone reporting a shop as wrong, not genuine or abusive. The seller is never
 * told who. Taking it down in the Abuse Queue suspends the seller.
 */
export const sellerReports = identitySchema.table(
  'seller_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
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
    check('seller_reports_reason_check', reportReasonCheck),
    check('seller_reports_note_check', sql`length(${table.note}) <= 500`),
    check('seller_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'actioned')`),
    check('seller_reports_resolved_together', sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`),
    // One open report per person per shop: reporting again changes nothing.
    uniqueIndex('seller_reports_one_open_per_person_idx')
      .on(table.sellerId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null`),
    // The Abuse Queue reads only open reports.
    index('seller_reports_open_idx').on(table.createdAt).where(sql`${table.resolvedAt} is null`),
  ],
);
