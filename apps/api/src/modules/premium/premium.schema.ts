import { sql } from 'drizzle-orm';
import { bigint, boolean, check, pgSchema, smallint, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const premiumSchema = pgSchema('premium');

/**
 * What membership costs, and whether we are selling it at all.
 *
 * The price was ₹499 in four hand-written places in the browser while the
 * business was giving membership away for three months, so the site quoted a
 * price nobody was being charged and no one could correct it without a deploy.
 *
 * One row, like referral.settings: `id` is a boolean fixed true by a CHECK, so
 * a second row cannot be inserted and "the settings" is always this row.
 *
 * The price is paise, as all money here is. Rupees in a float is how you end up
 * charging ₹498.99999.
 */
export const settings = premiumSchema.table(
  'settings',
  {
    id: boolean('id').default(true).primaryKey(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    pricePaise: bigint('price_paise', { mode: 'bigint' }).notNull(),
    /** Zero means we charge from day one. */
    freeTrialMonths: smallint('free_trial_months').notNull().default(0),
    /**
     * Owner phone numbers every account may reveal a month, free. An admin
     * setting so the launch can be more generous without a deploy; five is
     * what accounts have always had.
     */
    freeMonthlyReveals: smallint('free_monthly_reveals').notNull().default(5),
    /**
     * Whether anyone may actually buy membership. Apart from `is_enabled`,
     * which shows the price: launch shows it and charges nothing. Off until
     * the client decides to start charging, and no route sells without it.
     */
    isBillingEnabled: boolean('is_billing_enabled').notNull().default(false),
    /**
     * Owner phone numbers a paying member may reveal a month. Only read once
     * someone can buy membership.
     */
    memberMonthlyReveals: smallint('member_monthly_reveals').notNull().default(50),
    /**
     * What an owner pays so viewers reveal their number free. Only read once
     * `is_owner_billing_enabled` is on.
     */
    ownerPricePaise: bigint('owner_price_paise', { mode: 'bigint' })
      .notNull()
      .default(sql`49900`),
    /** Whether owners may buy the owner plan. Apart from the viewer switch; off at launch. */
    isOwnerBillingEnabled: boolean('is_owner_billing_enabled').notNull().default(false),
    /**
     * The last price, kept so members can be told what changed rather than only
     * what it costs now. Null until a price has actually moved.
     */
    previousPricePaise: bigint('previous_price_paise', { mode: 'bigint' }),
    priceChangedAt: timestamp('price_changed_at', { withTimezone: true }),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('premium_settings_id_check', sql`${table.id}`),
    check('premium_settings_price_paise_check', sql`${table.pricePaise} > 0`),
    check('premium_settings_owner_price_paise_check', sql`${table.ownerPricePaise} > 0`),
    check('premium_settings_previous_price_paise_check', sql`${table.previousPricePaise} > 0`),
    check('premium_settings_free_trial_months_check', sql`${table.freeTrialMonths} >= 0`),
    check(
      'premium_settings_free_monthly_reveals_check',
      sql`${table.freeMonthlyReveals} BETWEEN 1 AND 1000`,
    ),
    check(
      'premium_settings_member_monthly_reveals_check',
      sql`${table.memberMonthlyReveals} BETWEEN 1 AND 1000`,
    ),
    /**
     * A previous price without the moment it changed is unreadable, and a
     * change moment without the old price cannot say what it changed from.
     */
    check(
      'premium_settings_price_change_is_complete',
      sql`(${table.previousPricePaise} IS NULL) = (${table.priceChangedAt} IS NULL)`,
    ),
  ],
);
