import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  pgSchema,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const adsSchema = pgSchema('ads');

/** Where an ad shows. Mirrors AdPlacement in openapi.yaml; the CHECK below keeps the two honest. */
export const AD_PLACEMENTS = [
  'property_detail_sidebar',
  'property_search_inline',
  'property_search_sidebar',
  'properties_landing',
] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];

/**
 * One ad, whichever placement it sits in.
 *
 * Before this table the site had five TypeScript types for the same idea, each
 * with its own field names and fixture file, and no backend at all. Staff create
 * these in the admin console; self-serve ads wait on payments.
 *
 * `image_key` is null between creating an ad and uploading its picture. An ad
 * without one is never served. `target_url` is https only, checked here as well
 * as in the service, because it is where the click redirect sends people.
 */
export const ads = adsSchema.table(
  'ads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    placement: text('placement').$type<AdPlacement>().notNull(),
    advertiserName: text('advertiser_name').notNull(),
    headline: text('headline').notNull(),
    ctaLabel: text('cta_label').notNull(),
    targetUrl: text('target_url').notNull(),
    /** Null: every city. Matched case-insensitively against the visitor's city. */
    city: text('city'),
    imageKey: text('image_key'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    impressions: bigint('impressions', { mode: 'number' }).notNull().default(0),
    clicks: bigint('clicks', { mode: 'number' }).notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ads_placement_check',
      sql`${table.placement} IN ('property_detail_sidebar', 'property_search_inline', 'property_search_sidebar', 'properties_landing')`,
    ),
    check('ads_target_url_https', sql`${table.targetUrl} LIKE 'https://%'`),
    check('ads_window_check', sql`${table.endsAt} > ${table.startsAt}`),
    check('ads_counts_check', sql`${table.impressions} >= 0 AND ${table.clicks} >= 0`),
    // The public read: one placement, live now. Small table, but every page view asks.
    index('ads_live_idx')
      .on(table.placement, table.endsAt)
      .where(sql`${table.isActive} AND ${table.imageKey} IS NOT NULL`),
  ],
);

export type AdRow = typeof ads.$inferSelect;
