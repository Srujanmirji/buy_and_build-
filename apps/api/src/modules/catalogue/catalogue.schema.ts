import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { sellers, users } from '../identity/identity.schema.js';
import { reportReasonCheck } from '../reports/report-reasons.js';

export const catalogueSchema = pgSchema('catalogue');

/**
 * What the catalogue is organised by, as rows rather than an enum.
 *
 * This was a Postgres enum of eight values, which made every new category a
 * migration and a deploy. The client maintains this list himself — he is the
 * one entering the products — so a category he cannot add without an engineer
 * is a category he does not get.
 *
 * The slug is the key because it is what already sits in `skus.category` and
 * what the API has always sent. Keeping it means the eight existing values
 * migrate as themselves and no client has to change how it reads a product.
 */
export const categories = catalogueSchema.table(
  'categories',
  {
    slug: text('slug').primaryKey(),
    name: text('name').notNull(),
    /** The client's own order for the menu, not alphabetical. */
    sortOrder: integer('sort_order').notNull().default(0),
    /**
     * Retired rather than deleted. Products reference a category, so deleting
     * one would either orphan them or take them down with it.
     */
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('categories_slug_check', sql`${table.slug} ~ '^[a-z0-9_]{2,40}$'`),
    check('categories_name_check', sql`length(btrim(${table.name})) between 2 and 60`),
    index('categories_browse_idx').on(table.isActive, table.sortOrder),
  ],
);

/**
 * What a material *is*. Not what it costs.
 *
 * The price used to live here, when the platform was the only seller. It has
 * moved to `offers`, because several sellers may now stock the same bag of
 * cement at different prices — and if the product carried a price, the same
 * product would have to exist once per seller, spelled differently each time,
 * and nothing could be compared.
 *
 * GST stays here on purpose: 28% on cement and 18% on steel is a property of
 * the goods, not of who is selling them. A seller cannot undercut a rival by
 * declaring a lower tax rate.
 */
/**
 * The brands the client will sell, as a list he curates.
 *
 * `skus.brand` was free text, and free text splits. One import put JSW under
 * six spellings — JSW, JSW Steel, JSW Cement, JSW NeoSteel, JSW One MSME, JSW
 * Vishwas — so twenty-nine products sat on six pages instead of one, and a
 * buyer browsing by brand found a sixth of the range each time.
 *
 * Curated rather than derived, because the split is not always a mistake: JSW
 * Steel and JSW Cement are genuinely different businesses to a buyer, and
 * merging them automatically would be as wrong as leaving them apart. Somebody
 * who knows the market decides, and this is where that decision lives.
 *
 * Same shape as `categories`: a slug the URL uses and products reference, a
 * name a person reads, and retirement rather than deletion.
 */
export const brands = catalogueSchema.table(
  'brands',
  {
    slug: text('slug').primaryKey(),
    name: text('name').notNull(),
    /** The client's own order, not alphabetical. Tens, so one can be inserted. */
    sortOrder: integer('sort_order').notNull().default(0),
    /**
     * Retired rather than deleted. Products reference a brand, so deleting one
     * would either orphan them or take them off sale with it.
     */
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('brands_slug_check', sql`${table.slug} ~ '^[a-z0-9_]{2,60}$'`),
    check('brands_name_check', sql`length(btrim(${table.name})) between 1 and 80`),
    index('brands_browse_idx').on(table.isActive, table.sortOrder),
  ],
);

/**
 * A narrower shelf inside a category: OPC, PPC and White Cement in Cement.
 * Its own table rather than a category with a parent, so a product's
 * category stays one of the top-level ones every screen already lists, and a
 * sub-category is only ever an extra, optional narrowing of it.
 *
 * A row with a parent is a type, one level further in: Copper Wires in Wires &
 * Cables in Electrical. Types share the table, so a key means one shelf
 * whichever level it is, and there is no fourth level: a type's parent is
 * always a sub-category of the same category (checked when it is saved).
 */
export const subcategories = catalogueSchema.table(
  'subcategories',
  {
    slug: text('slug').primaryKey(),
    categorySlug: text('category_slug')
      .notNull()
      .references(() => categories.slug),
    /** On a type, the sub-category it is in; null on a sub-category. */
    parentSlug: text('parent_slug').references((): AnyPgColumn => subcategories.slug),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Retired rather than deleted, as a category is: products point at it. */
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('subcategories_slug_check', sql`${table.slug} ~ '^[a-z0-9_]{2,40}$'`),
    check('subcategories_name_check', sql`length(btrim(${table.name})) between 2 and 60`),
    check('subcategories_parent_check', sql`${table.parentSlug} <> ${table.slug}`),
    index('subcategories_category_idx').on(table.categorySlug, table.sortOrder),
  ],
);

/**
 * One product with options, e.g. "JSW Neosteel TMT Fe 550D" with Diameter and
 * Grade. Each option combination is still a row in `skus` (8 mm / Fe 550D),
 * so a seller's price, stock and dispatch time stay on one offer per option
 * and nothing that names a sku (offers, orders, enquiries) changes.
 *
 * `optionNames` sets the order the pickers appear in. Every sku in the group
 * has a value for each name; the service checks that, and that no two skus in
 * one group are the same combination.
 */
export const productGroups = catalogueSchema.table(
  'product_groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    category: text('category')
      .notNull()
      .references(() => categories.slug),
    brand: text('brand')
      .notNull()
      .references(() => brands.slug),
    optionNames: text('option_names').array().notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'product_groups_option_names_check',
      sql`cardinality(${table.optionNames}) between 1 and 3`,
    ),
    index('product_groups_name_trgm_idx').using('gin', table.name.op('gin_trgm_ops')),
  ],
);

/**
 * Products that look like options of one product, found from their names by
 * scripts/suggest-product-groups.ts, for the team to approve, change or
 * dismiss in the admin. Kept apart from `product_groups` on purpose: until
 * someone approves it, no product belongs to anything, so neither buyers nor
 * sellers see a grouping nobody has checked.
 *
 * `fingerprint` is the suggestion's products, sorted, so running the script
 * again neither repeats a suggestion nor brings back a dismissed one.
 */
export const productGroupSuggestions = catalogueSchema.table(
  'product_group_suggestions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    category: text('category')
      .notNull()
      .references(() => categories.slug),
    brand: text('brand')
      .notNull()
      .references(() => brands.slug),
    optionNames: text('option_names').array().notNull(),
    /** [{ skuId, values: { Diameter: "8 mm" } }], in the order to show them. */
    options: jsonb('options').$type<{ skuId: string; values: Record<string, string> }[]>().notNull(),
    fingerprint: text('fingerprint').notNull(),
    status: text('status').notNull().default('pending'),
    /** The group it became, once approved. */
    groupId: uuid('group_id').references(() => productGroups.id, { onDelete: 'set null' }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('product_group_suggestions_fingerprint_idx').on(table.fingerprint),
    index('product_group_suggestions_status_idx').on(table.status, table.createdAt),
    check('product_group_suggestions_status_check', sql`${table.status} in ('pending', 'approved', 'dismissed')`),
    check('product_group_suggestions_options_is_list', sql`jsonb_typeof(${table.options}) = 'array'`),
  ],
);

export const skus = catalogueSchema.table(
  'skus',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuCode: text('sku_code').notNull().unique(),
    name: text('name').notNull(),
    category: text('category')
      .notNull()
      .references(() => categories.slug),
    /**
     * Optionally, the sub-category inside `category` (OPC in Cement). The
     * service keeps it inside the product's own category.
     */
    subcategory: text('subcategory').references(() => subcategories.slug),
    /** Optionally, the type inside `subcategory` (Copper Wires in Wires & Cables). Never set without it. */
    productType: text('product_type').references(() => subcategories.slug),
    /**
     * The brand's slug, not its name — the name is on `brands` and can be
     * corrected there without touching a product.
     */
    brand: text('brand')
      .notNull()
      .references(() => brands.slug),
    specification: text('specification').notNull().default(''),
    /**
     * The product's labelled specifications (Grade: OPC 53, Weight: 50 kg),
     * in the order the admin set them. A list rather than columns: cement,
     * wire and tiles have nothing in common to make columns of.
     */
    specs: jsonb('specs').$type<{ label: string; value: string }[]>().notNull().default(sql`'[]'::jsonb`),
    /** What it is and what it is used for. Empty until somebody writes it. */
    description: text('description').notNull().default(''),
    /**
     * Short selling points, one line each ("Quick setting", "Low heat of
     * hydration"), in the admin's order. The product page's Key features tab.
     */
    features: jsonb('features').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /**
     * More photos after `imageUrl`, in the order the product page's gallery
     * shows them. https addresses only, as `imageUrl` is checked.
     */
    images: jsonb('images').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** The goods' HSN code for GST invoices: 4, 6 or 8 digits. */
    hsnCode: text('hsn_code'),
    /**
     * The product with options this is one option of, and its values for
     * that product's option names: {"Diameter": "8 mm", "Grade": "Fe 550D"}.
     * Null and empty for a product with no options. Leaving a group sets it
     * back to null rather than deleting anything.
     */
    groupId: uuid('group_id').references(() => productGroups.id, { onDelete: 'set null' }),
    optionValues: jsonb('option_values')
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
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
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('skus_type_needs_subcategory', sql`${table.productType} is null or ${table.subcategory} is not null`),
    check('skus_gst_rate_bp_check', sql`${table.gstRateBp} between 0 and 10000`),
    check('skus_hsn_code_check', sql`${table.hsnCode} ~ '^[0-9]{4,8}$'`),
    check('skus_specs_is_list', sql`jsonb_typeof(${table.specs}) = 'array'`),
    check('skus_features_is_list', sql`jsonb_typeof(${table.features}) = 'array'`),
    check('skus_images_is_list', sql`jsonb_typeof(${table.images}) = 'array'`),
    check('skus_option_values_is_object', sql`jsonb_typeof(${table.optionValues}) = 'object'`),
    // One sku per option combination within a group.
    uniqueIndex('skus_group_options_idx')
      .on(table.groupId, table.optionValues)
      .where(sql`${table.groupId} is not null`),
    check('skus_rating_sum_check', sql`${table.ratingSum} >= 0`),
    check('skus_rating_count_check', sql`${table.ratingCount} >= 0`),
    // A rating total with nobody behind it would render as an average of
    // something divided by zero.
    check(
      'skus_rating_needs_raters',
      sql`${table.ratingCount} > 0 or ${table.ratingSum} = 0`,
    ),
    index('skus_browse_idx').on(table.category, table.isActive),
    // For the admin search, `ILIKE '%term%'` on any of the three: a btree
    // cannot help a leading wildcard, a trigram index can. One per column so
    // the planner can OR them together.
    index('skus_name_trgm_idx').using('gin', table.name.op('gin_trgm_ops')),
    index('skus_brand_trgm_idx').using('gin', table.brand.op('gin_trgm_ops')),
    index('skus_sku_code_trgm_idx').using('gin', table.skuCode.op('gin_trgm_ops')),
  ],
);

/**
 * One seller's terms for one product.
 *
 * This is where price, stock and delivery live now. The buyer's pincode decides
 * which sellers they can see, so the same bag of cement is one product with an
 * offer from every seller who stocks it — comparable, and spelled once.
 *
 * `sellerId` is null for the platform's own stock. The twelve materials this
 * project shipped with are the platform's, because they predate any seller
 * existing; a null offer takes no commission and owes nobody a payout. When the
 * client names a real seller for them, it is an UPDATE rather than a migration.
 */
export const offers = catalogueSchema.table(
  'offers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'restrict' }),
    sellerId: uuid('seller_id').references(() => sellers.id, { onDelete: 'restrict' }),
    /** What this seller charges. MRP is the struck-through number and never bills. */
    pricePaise: bigint('price_paise', { mode: 'bigint' }).notNull(),
    mrpPaise: bigint('mrp_paise', { mode: 'bigint' }),
    inStock: boolean('in_stock').notNull().default(true),
    /**
     * How many units this seller has, or null if he does not count.
     *
     * Nullable on purpose. A cement dealer with forty bags wants the number
     * kept; a fabricator making to order has no meaningful count, and forcing
     * one on him would mean inventing a figure that goes stale — worse than
     * the honest `inStock` boolean he already has.
     *
     * Where it is set, it comes down when **payment succeeds**, not when the
     * order is placed. Orders cannot be cancelled here, so a basket abandoned
     * before payment would otherwise hold stock forever with nothing able to
     * release it.
     */
    stockQty: integer('stock_qty'),
    minOrderQty: integer('min_order_qty').notNull().default(1),
    /**
     * How many days this seller takes to send it out; 0 is the same day.
     * Null until the seller says, and shown as nothing rather than guessed.
     */
    dispatchDays: smallint('dispatch_days'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('offers_price_paise_check', sql`${table.pricePaise} > 0`),
    check('offers_dispatch_days_check', sql`${table.dispatchDays} between 0 and 60`),
    check('offers_mrp_paise_check', sql`${table.mrpPaise} is null or ${table.mrpPaise} > 0`),
    check('offers_min_order_qty_check', sql`${table.minOrderQty} > 0`),
    // One offer per seller per product. Two would be two prices for the same
    // thing from the same shop, and nothing could say which one bills.
    uniqueIndex('offers_seller_sku_idx').on(table.skuId, table.sellerId),
    // Postgres treats nulls as distinct, so the rule above does not cover the
    // platform's own stock. This is the same rule for the null case.
    uniqueIndex('offers_platform_sku_idx')
      .on(table.skuId)
      .where(sql`${table.sellerId} is null`),
    check('offers_stock_qty_check', sql`${table.stockQty} is null or ${table.stockQty} >= 0`),
    index('offers_browse_idx').on(table.sellerId, table.isActive),
  ],
);

/**
 * A buyer reporting a material as wrong, not genuine or abusive. The report is
 * about the product page; a note can name the seller. Staff resolve it in the
 * Abuse Queue, where taking it down sets the product inactive.
 */
/**
 * Products a seller has chosen but not priced yet. Apart from `offers`, where a
 * price is required, so nothing here can reach a buyer. Pricing one moves it.
 */
export const sellerPicks = catalogueSchema.table(
  'seller_picks',
  {
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.sellerId, table.skuId] })],
);

export const productReports = catalogueSchema.table(
  'product_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'cascade' }),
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
    check('product_reports_reason_check', reportReasonCheck),
    check('product_reports_note_check', sql`length(${table.note}) <= 500`),
    check('product_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'actioned')`),
    check('product_reports_resolved_together', sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`),
    // One open report per person per sku: reporting again changes nothing.
    uniqueIndex('product_reports_one_open_per_person_idx')
      .on(table.skuId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null`),
    // The Abuse Queue reads only open reports.
    index('product_reports_open_idx').on(table.createdAt).where(sql`${table.resolvedAt} is null`),
  ],
);

/**
 * A product the sub-category script thinks belongs in a sub-category (and
 * sometimes, for Kitchen & Bath or Hardware, another category), waiting for
 * the team. Nothing about the product changes until one is approved; a
 * dismissed one is never suggested again for that product.
 */
export const subcategorySuggestions = catalogueSchema.table(
  'subcategory_suggestions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'cascade' }),
    categorySlug: text('category_slug')
      .notNull()
      .references(() => categories.slug),
    subcategorySlug: text('subcategory_slug')
      .notNull()
      .references(() => subcategories.slug),
    /** The words in the product's name that matched, for the team to see why. */
    matched: text('matched').notNull(),
    status: text('status').notNull().default('pending'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('subcategory_suggestions_product_idx').on(table.skuId, table.subcategorySlug),
    index('subcategory_suggestions_status_idx').on(table.status, table.categorySlug),
    check('subcategory_suggestions_status_check', sql`${table.status} in ('pending', 'approved', 'dismissed')`),
  ],
);

