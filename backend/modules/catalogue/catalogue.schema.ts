import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgSchema,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const catalogueSchema = pgSchema('catalogue');

export const skuCategory = catalogueSchema.enum('sku_category', [
  'cement',
  'steel',
  'plywood',
  'paints',
  'electrical',
  'plumbing',
  'hardware',
  'kitchen_bath',
]);

/**
 * What a material costs. The server's answer, not the browser's.
 *
 * This table exists because of one rule: an order may never be priced by the
 * client that places it. The cart in the browser carries a full SKU object
 * including `pricePaise`, and that is fine for showing a running total — but if
 * checkout posted those numbers and the server stored them, anyone could buy a
 * tonne of cement for a paisa by editing localStorage. Orders price themselves
 * by looking each SKU up here.
 */
export const skus = catalogueSchema.table(
  'skus',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuCode: text('sku_code').notNull().unique(),
    name: text('name').notNull(),
    category: skuCategory('category').notNull(),
    brand: text('brand').notNull(),
    specification: text('specification').notNull().default(''),
    /** What we charge. MRP is the struck-through number and never bills. */
    pricePaise: bigint('price_paise', { mode: 'bigint' }).notNull(),
    mrpPaise: bigint('mrp_paise', { mode: 'bigint' }),
    unit: text('unit').notNull(),
    /**
     * GST in basis points — 1800 = 18%.
     *
     * Per SKU rather than one global rate because India taxes these goods
     * differently: cement sits at 28% and steel at 18%. A single hardcoded
     * 18% (which is what the browser does today) silently under-collects on
     * every bag of cement sold.
     */
    gstRateBp: smallint('gst_rate_bp').notNull().default(1800),
    /**
     * Display fields the materials page needs.
     *
     * These lived only in the frontend fixture, which is why browsing showed
     * one set of products while checkout priced from another. Stored here so
     * adding a product is a row rather than a code change.
     */
    imageUrl: text('image_url'),
    badge: text('badge'),
    deliveryTime: text('delivery_time'),
    isQrVerified: boolean('is_qr_verified').notNull().default(false),
    /** Same shape as providers: an average is derived, never stored. */
    ratingSum: integer('rating_sum').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    inStock: boolean('in_stock').notNull().default(true),
    minOrderQty: integer('min_order_qty').notNull().default(1),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('skus_price_paise_check', sql`${table.pricePaise} > 0`),
    check('skus_mrp_paise_check', sql`${table.mrpPaise} is null or ${table.mrpPaise} > 0`),
    check('skus_gst_rate_bp_check', sql`${table.gstRateBp} between 0 and 10000`),
    check('skus_min_order_qty_check', sql`${table.minOrderQty} > 0`),
    check('skus_rating_sum_check', sql`${table.ratingSum} >= 0`),
    check('skus_rating_count_check', sql`${table.ratingCount} >= 0`),
    // A rating total with nobody behind it would render as an average of
    // something divided by zero.
    check(
      'skus_rating_needs_raters',
      sql`${table.ratingCount} > 0 or ${table.ratingSum} = 0`,
    ),
    index('skus_browse_idx').on(table.category, table.isActive),
  ],
);
