import { sql } from 'drizzle-orm';
import {
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  check,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { users } from '../../identity/identity.schema.js';
import { providers, serviceCategories, tradesSchema } from '../trades.schema.js';

export const serviceDefinitions = tradesSchema.table(
  'service_definitions',
  {
    id: text('id').primaryKey(),
    category: text('category')
      .notNull()
      .references(() => serviceCategories.slug),
    name: text('name').notNull(),
    mode: text('mode').notNull(),
    niche: text('niche').notNull(),
    description: text('description').notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [check('service_mode_check', sql`${t.mode} in ('contact','quote','package')`)],
);

export const serviceOfferings = tradesSchema.table(
  'service_offerings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
    serviceId: text('service_id')
      .notNull()
      .references(() => serviceDefinitions.id),
    title: text('title').notNull(),
    pricePaise: integer('price_paise').notNull(),
    unit: text('unit').notNull(),
    inclusions: text('inclusions').notNull(),
    pincodes: text('pincodes').array().notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [
    check('service_price_positive', sql`${t.pricePaise} > 0`),
    index('offering_provider_idx').on(t.providerId),
  ],
);

export const serviceSlots = tradesSchema.table(
  'service_slots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    offeringId: uuid('offering_id')
      .notNull()
      .references(() => serviceOfferings.id),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    capacity: integer('capacity').notNull().default(1),
    reserved: integer('reserved').notNull().default(0),
  },
  (t) => [
    check(
      'service_slot_capacity',
      sql`${t.capacity} between 1 and 50 and ${t.reserved} between 0 and ${t.capacity}`,
    ),
    check('service_slot_time', sql`${t.endsAt} > ${t.startsAt}`),
    uniqueIndex('service_slot_unique').on(t.offeringId, t.startsAt),
  ],
);

export const serviceRequests = tradesSchema.table(
  'service_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id),
    serviceId: text('service_id')
      .notNull()
      .references(() => serviceDefinitions.id),
    brief: text('brief').notNull(),
    pincode: text('pincode').notNull(),
    address: text('address').notNull(),
    preferredDate: text('preferred_date'),
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    // Null from an app too old to send one; nulls never collide in the index.
    idempotencyKey: uuid('idempotency_key'),
  },
  (t) => [
    index('service_request_customer').on(t.customerId),
    uniqueIndex('service_request_idempotency').on(t.customerId, t.idempotencyKey),
    check('service_request_status_check', sql`${t.status} in ('open','accepted','withdrawn')`),
  ],
);

export const requestRecipients = tradesSchema.table(
  'request_recipients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => serviceRequests.id),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
  },
  (t) => [
    uniqueIndex('service_recipient_unique').on(t.requestId, t.providerId),
    // A business's inbox reads by provider, which the unique index above cannot serve.
    index('service_recipient_provider').on(t.providerId),
  ],
);

export const serviceQuotes = tradesSchema.table(
  'service_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => serviceRequests.id),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
    pricePaise: integer('price_paise').notNull(),
    scope: text('scope').notNull(),
    exclusions: text('exclusions').notNull(),
    materials: text('materials').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('offered'),
  },
  (t) => [
    check('service_quote_price', sql`${t.pricePaise} > 0`),
    index('service_quotes_request').on(t.requestId),
    check(
      'service_quote_status_check',
      sql`${t.status} in ('offered','superseded','accepted','declined','withdrawn')`,
    ),
  ],
);

export const serviceJobs = tradesSchema.table(
  'service_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
    serviceId: text('service_id')
      .notNull()
      .references(() => serviceDefinitions.id),
    requestId: uuid('request_id').references(() => serviceRequests.id),
    quoteId: uuid('quote_id').references(() => serviceQuotes.id),
    slotId: uuid('slot_id').references(() => serviceSlots.id),
    scheduledStart: timestamp('scheduled_start', { withTimezone: true }),
    scheduledEnd: timestamp('scheduled_end', { withTimezone: true }),
    quantity: integer('quantity').notNull().default(1),
    pricePaise: integer('price_paise').notNull(),
    scope: text('scope').notNull(),
    address: text('address').notNull(),
    pincode: text('pincode').notNull(),
    niche: text('niche').notNull(),
    status: text('status').notNull().default('requested'),
    disputedFrom: text('disputed_from'),
    arrivalCode: text('arrival_code').notNull(),
    paymentStatus: text('payment_status').notNull().default('pay_provider_directly'),
    codeAttempts: integer('code_attempts').notNull().default(0),
    codeLockedUntil: timestamp('code_locked_until', { withTimezone: true }),
    pendingPricePaise: integer('pending_price_paise'),
    pendingScope: text('pending_scope'),
    idempotencyKey: uuid('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('service_job_request').on(t.requestId),
    uniqueIndex('service_job_quote').on(t.quoteId),
    uniqueIndex('service_job_idempotency').on(t.customerId, t.idempotencyKey),
    check('service_job_money', sql`${t.pricePaise} > 0 and ${t.quantity} between 1 and 100`),
    index('service_job_provider').on(t.providerId),
    // Every status the service writes (services.service.ts). A new one needs a migration.
    check(
      'service_job_status_check',
      sql`${t.status} in ('requested','accepted','scheduled','on_the_way','arrived','in_progress','site_visit','planning','milestone_work','milestone_review','milestone_approved','inspection','awaiting_approval','repairing','testing','completion_pending','completed','cancelled','rejected','disputed')`,
    ),
    check(
      'service_job_payment_status_check',
      sql`${t.paymentStatus} in ('pay_provider_directly','customer_reported','provider_acknowledged')`,
    ),
  ],
);

export const serviceEvents = tradesSchema.table(
  'service_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => serviceJobs.id),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id),
    action: text('action').notNull(),
    detail: text('detail').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('service_event_job').on(t.jobId, t.createdAt),
    // Account deletion blanks the reasons a person gave.
    index('service_event_actor').on(t.actorId),
  ],
);

export const serviceMessages = tradesSchema.table(
  'service_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => serviceRequests.id),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // Account deletion removes whole threads, by request, business and sender.
  (t) => [
    index('service_message_request').on(t.requestId),
    index('service_message_provider').on(t.providerId),
    index('service_message_sender').on(t.senderId),
  ],
);
export const serviceReviews = tradesSchema.table(
  'service_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => serviceJobs.id),
    rating: integer('rating').notNull(),
    body: text('body').notNull(),
  },
  (t) => [
    uniqueIndex('service_review_job').on(t.jobId),
    check('service_review_rating', sql`${t.rating} between 1 and 5`),
  ],
);

export const serviceAttachments = tradesSchema.table(
  'service_attachments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => serviceRequests.id),
    storageKey: text('storage_key').notNull(),
    fileName: text('file_name').notNull(),
  },
  (t) => [index('service_attachment_request').on(t.requestId)],
);
