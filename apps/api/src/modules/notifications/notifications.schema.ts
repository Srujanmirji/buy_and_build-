import { sql } from 'drizzle-orm';
import { check, index, pgSchema, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const notificationsSchema = pgSchema('notifications');

/**
 * The kinds of thing that notify somebody. One per real state change in the
 * code — see docs/architecture/notifications.md for where each is written and who gets it.
 */
export const NOTIFICATION_KINDS = [
  'service_update',
  'order_confirmed',
  'order_received',
  'order_dispatched',
  'order_delivered',
  'order_delivered_seller',
  'seller_application_approved',
  'seller_application_rejected',
  'seller_application_more_info',
  'agent_application_approved',
  'agent_application_rejected',
  'agent_application_more_info',
  'support_replied',
  'listing_approved',
  'listing_rejected',
  'listing_paused',
  'listing_restored',
  'contact_revealed',
  'enquiry_received',
  'material_enquiry_received',
  'saved_search_match',
  'project_reviewed',
  'requirement_response',
  // To a responder the buyer answered.
  'requirement_answered',
  'listing_expiring',
  'listing_expired',
  'listing_photo_removed',
  // To everyone who saved a listing: it was sold or rented, or its price dropped.
  'saved_listing_unavailable',
  'saved_listing_price_drop',
  'order_cancelled',
  'order_refunded',
  'order_refunded_seller',
  // To an agent, when their payout bank account is set or changed.
  'payout_account_changed',
  'payment_unapplied',
  // To the account, when the number it signs in with is changed.
  'phone_changed',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * An inbox entry, and the outbox row its push is sent from.
 *
 * Written in the same transaction as the change that caused it — an order
 * delivered, an application approved — so a rolled-back delivery takes its
 * notification with it. The push is an HTTP call that cannot roll back, so it
 * happens after commit, driven by `push_status` here. That is the whole
 * design: no queue, because this table is the queue.
 *
 * Title and body are stored rendered, and are lock-screen safe: never a phone
 * number, never a delivery code, never a full address. Anything sensitive is
 * behind `link`, behind sign-in.
 */
export const notifications = notificationsSchema.table(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    /** An in-app path. Never a URL — enforced below. */
    link: text('link'),
    /**
     * Set for events that happen once per thing — `order:BNB-…:confirmed`.
     * The payment gateway sends duplicate webhooks; this is what stops a second "Order
     * confirmed". Null for events that legitimately repeat. Postgres allows
     * any number of nulls under a unique index.
     */
    dedupeKey: text('dedupe_key').unique(),
    readAt: timestamp('read_at', { withTimezone: true }),
    pushStatus: text('push_status').notNull().default('pending'),
    pushAttempts: smallint('push_attempts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'notifications_kind_check',
      sql.raw(`kind in (${NOTIFICATION_KINDS.map((kind) => `'${kind}'`).join(', ')})`),
    ),
    check('notifications_title_check', sql`length(btrim(${table.title})) between 1 and 80`),
    check('notifications_body_check', sql`length(${table.body}) between 1 and 240`),
    // An in-app path only. A notification that can open an arbitrary URL is a
    // phishing link the moment any part of its text comes from a user.
    check(
      'notifications_link_check',
      sql`${table.link} is null or ${table.link} ~ '^/[A-Za-z0-9/_-]*$'`,
    ),
    check(
      'notifications_push_status_check',
      sql`${table.pushStatus} in ('pending', 'sending', 'sent', 'no_device', 'failed')`,
    ),
    check('notifications_push_attempts_check', sql`${table.pushAttempts} between 0 and 10`),
    // The inbox, newest first.
    index('notifications_inbox_idx').on(table.userId, table.createdAt.desc()),
    // The badge — partial, so it stays the size of what is unread.
    index('notifications_unread_idx').on(table.userId).where(sql`${table.readAt} is null`),
    // The push sweeper — partial for the same reason.
    index('notifications_push_pending_idx')
      .on(table.createdAt)
      .where(sql`${table.pushStatus} in ('pending', 'sending')`),
  ],
);

/**
 * A phone that can receive push. The token is the primary key on purpose: a
 * token belongs to at most one account, so when a phone changes hands and
 * somebody else signs in, registering moves it — otherwise the previous
 * owner's order updates keep arriving on a phone they sold.
 */
export const devices = notificationsSchema.table(
  'devices',
  {
    token: text('token').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('devices_platform_check', sql`${table.platform} in ('android', 'ios')`),
    check('devices_token_check', sql`${table.token} ~ '^ExponentPushToken\\[.+\\]$'`),
    index('devices_user_idx').on(table.userId),
  ],
);
