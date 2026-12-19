import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const billingSchema = pgSchema('billing');

/** Our words for where a membership stands; Cashfree's are mapped in subscription-state.ts. */
export const SUBSCRIPTION_STATUS_VALUES = [
  'pending',
  'active',
  'on_hold',
  'cancelled',
  'expired',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUS_VALUES)[number];

/** Which plan a subscription is for: a viewer pays to reveal contacts, an owner pays so viewers reveal theirs free. */
export const PLAN_VALUES = ['viewer', 'owner'] as const;
export type Plan = (typeof PLAN_VALUES)[number];

/** Who bills the member: Cashfree on the web, Google Play and the App Store for in-app Premium. */
export const GATEWAY_VALUES = ['cashfree', 'play', 'apple'] as const;
export type Gateway = (typeof GATEWAY_VALUES)[number];

/**
 * One member's recurring membership at Cashfree.
 *
 * The row says what Cashfree told us last, never what the browser said: it is
 * written only from a signed webhook or a server-side lookup (billing.service).
 *
 * `price_paise` is what this member agreed to pay, kept because the price in
 * `premium.settings` moves and a member must not be told a different number.
 */
export const subscriptions = billingSchema.table(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** Ours, sent to Cashfree as `subscription_id`; for Google Play, the purchase token; for the App Store, the original transaction id. */
    gatewaySubscriptionId: text('gateway_subscription_id').notNull(),
    gateway: text('gateway').notNull().default('cashfree'),
    /** The Play product this was bought as; null for Cashfree. */
    productId: text('product_id'),
    plan: text('plan').notNull().default('viewer'),
    status: text('status').notNull().default('pending'),
    pricePaise: bigint('price_paise', { mode: 'bigint' }).notNull(),
    /** Opens the Cashfree checkout; only ever sent back to the member who owns the row. */
    sessionId: text('session_id'),
    /** Paid through here: the next charge date Cashfree gave while active. */
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true }),
    /**
     * When the gateway answer behind `status` was asked for. A slower lookup
     * that finishes late must not overwrite a newer one.
     */
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('subscriptions_gateway_subscription_id_key').on(table.gatewaySubscriptionId),
    // One live membership per member and plan: a second "Subscribe" while one
    // is open would charge twice.
    uniqueIndex('subscriptions_one_open_per_user_plan')
      .on(table.userId, table.plan)
      .where(sql`${table.status} in ('pending', 'active', 'on_hold')`),
    index('subscriptions_reconcile_idx')
      .on(table.checkedAt)
      .where(sql`${table.status} in ('pending', 'active', 'on_hold', 'cancelled')`),
    check('subscriptions_gateway_check', sql`${table.gateway} in ('cashfree', 'play', 'apple')`),
    check('subscriptions_plan_check', sql`${table.plan} in ('viewer', 'owner')`),
    check('subscriptions_price_paise_check', sql`${table.pricePaise} > 0`),
    check(
      'subscriptions_status_check',
      sql`${table.status} in ('pending', 'active', 'on_hold', 'cancelled', 'expired')`,
    ),
  ],
);
