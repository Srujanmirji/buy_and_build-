import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  min,
  or,
  sql,
} from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { searchWords } from '../../platform/database/search-words.js';
import { brands, categories, offers, productGroups, skus, subcategories } from '../catalogue/catalogue.schema.js';
import { sellerPincodes, sellers, users } from '../identity/identity.schema.js';
import { ledgerEntries } from '../payouts/payouts.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import type { OrderAudience } from '../notifications/order-messages.js';
import { withFreshCode } from '../../platform/database/unique-code.js';
import { ConflictError } from '../../platform/http/app-error.js';
import {
  enquiryStatus,
  materialEnquiries,
  orderItems,
  orders,
  orderStatus,
  refunds,
} from './orders.schema.js';

/**
 * A seller who may sell: not suspended, and his account not disabled by an
 * admin. Two separate switches, and either one takes him off sale. Needs
 * `users` joined on `sellers.userId`.
 */
const SELLER_OPEN = and(eq(sellers.status, 'active'), isNull(users.disabledAt));

export interface SkuPage {
  limit: number;
  offset: number;
}

export type SkuSort = 'relevance' | 'price_asc' | 'price_desc';

/** What a catalogue read narrows to. Every field optional: none is the whole shelf. */
export interface SkuQuery {
  q?: string;
  category?: string;
  brands?: string[];
  inStock?: boolean;
  sort?: SkuSort;
  /** Only these products, by sku code: a product page. */
  codes?: string[];
  /** Only products in one of these sub-categories or types (OPC, OPC 53 Grade in Cement). */
  subcategories?: string[];
  /** Only products one of these sellers, by id, sells here. */
  sellers?: string[];
  /** Only the products these offers are on: a basket being priced. */
  offerIds?: string[];
  /**
   * Only products some seller who reaches here prices within this, with GST,
   * in paise: what the buyer sees on the card. Either end may be left open.
   */
  minPricePaise?: number;
  maxPricePaise?: number;
  page?: SkuPage;
}

export interface NewOrderLine {
  /** The platform's cut, snapshotted so a rate change cannot rewrite it. */
  commissionBp: number;
  commissionPaise: number;
  gstRateBp: number;
  lineGstPaise: number;
  lineSubtotalPaise: number;
  name: string;
  offerId: string;
  quantity: number;
  sellerId: string | null;
  skuCode: string;
  skuId: string;
  unit: string;
  unitPricePaise: number;
}

export interface NewOrder {
  /** One seller per order. Null is the platform's own stock. */
  sellerId: string | null;
  deliveryAddress: string;
  deliveryName: string;
  deliveryPaise: number;
  deliveryPhone: string;
  deliveryPincode: string;
  deliverySlot: string;
  gstPaise: number;
  items: NewOrderLine[];
  subtotalPaise: number;
  totalPaise: number;
  userId: string;
  idempotencyKey?: string | null;
}

const RETURN_ORDER = {
  id: orders.id,
  deliveryCode: orders.deliveryCode,
  deliveredAt: orders.deliveredAt,
  paymentStatus: orders.paymentStatus,
  gatewayOrderId: orders.gatewayOrderId,
  gatewayPaymentId: orders.gatewayPaymentId,
  paidAt: orders.paidAt,
  orderCode: orders.orderCode,
  status: orders.status,
  deliveryName: orders.deliveryName,
  deliveryPhone: orders.deliveryPhone,
  deliveryPincode: orders.deliveryPincode,
  deliveryAddress: orders.deliveryAddress,
  deliverySlot: orders.deliverySlot,
  sellerId: orders.sellerId,
  subtotalPaise: orders.subtotalPaise,
  gstPaise: orders.gstPaise,
  deliveryPaise: orders.deliveryPaise,
  totalPaise: orders.totalPaise,
  placedAt: orders.placedAt,
};

const SELECT_ITEM = {
  orderId: orderItems.orderId,
  skuId: orderItems.skuId,
  offerId: orderItems.offerId,
  sellerId: orderItems.sellerId,
  skuCode: orderItems.skuCode,
  name: orderItems.name,
  unit: orderItems.unit,
  unitPricePaise: orderItems.unitPricePaise,
  gstRateBp: orderItems.gstRateBp,
  quantity: orderItems.quantity,
  lineSubtotalPaise: orderItems.lineSubtotalPaise,
  lineGstPaise: orderItems.lineGstPaise,
};

/**
 * A product and the terms it is sold on, as one row.
 *
 * Named once because both the browse and the pricing query must see the same
 * columns: a shelf that reads one list and an invoice that reads another is the
 * bug this whole table split exists to prevent.
 */
const SKU_WITH_OFFER = {
  id: skus.id,
  skuCode: skus.skuCode,
  name: skus.name,
  category: skus.category,
  categoryName: categories.name,
  brand: skus.brand,
  /**
   * What to show a person, e.g. "UltraTech".
   *
   * Sent with the product for the same reason `categoryName` is: `brand` is a
   * slug now, and a client keeping its own map of slugs to names goes stale the
   * moment the admin renames one. Without this the shelf reads "ultratech".
   */
  brandName: brands.name,
  specification: skus.specification,
  specs: skus.specs,
  description: skus.description,
  features: skus.features,
  images: skus.images,
  hsnCode: skus.hsnCode,
  groupId: skus.groupId,
  subcategory: skus.subcategory,
  productType: skus.productType,
  // A subquery rather than a join, so every read of these columns gets it.
  subcategoryName: sql<string | null>`(select ${subcategories.name} from ${subcategories} where ${subcategories.slug} = ${skus.subcategory})`,
  productTypeName: sql<string | null>`(select ${subcategories.name} from ${subcategories} where ${subcategories.slug} = ${skus.productType})`,
  unit: skus.unit,
  gstRateBp: skus.gstRateBp,
  imageUrl: skus.imageUrl,
  badge: skus.badge,
  deliveryTime: skus.deliveryTime,
  isQrVerified: skus.isQrVerified,
  ratingSum: skus.ratingSum,
  ratingCount: skus.ratingCount,
  offerId: offers.id,
  sellerId: offers.sellerId,
  sellerName: sellers.businessName,
  pricePaise: offers.pricePaise,
  mrpPaise: offers.mrpPaise,
  inStock: offers.inStock,
  stockQty: offers.stockQty,
  minOrderQty: offers.minOrderQty,
};

/**
 * The same columns plus the seller's name, for reads.
 *
 * `returning` cannot join, so a write path gets `RETURN_ORDER` and supplies
 * the name from what it already knows. Both shapes are built from one list so
 * they cannot drift into disagreeing about an order.
 */
const SELECT_ORDER = { ...RETURN_ORDER, sellerName: sellers.businessName };

/** An order as its seller sees it: no buyer name, phone or address. */
const SELLER_ORDER = {
  id: orders.id,
  orderCode: orders.orderCode,
  status: orders.status,
  paymentStatus: orders.paymentStatus,
  placedAt: orders.placedAt,
  paidAt: orders.paidAt,
  dispatchedAt: orders.dispatchedAt,
  deliveredAt: orders.deliveredAt,
  deliveryPincode: orders.deliveryPincode,
  deliverySlot: orders.deliverySlot,
  subtotalPaise: orders.subtotalPaise,
  gstPaise: orders.gstPaise,
  deliveryPaise: orders.deliveryPaise,
  totalPaise: orders.totalPaise,
};

const SELLER_ORDER_ITEM = {
  orderId: orderItems.orderId,
  skuCode: orderItems.skuCode,
  name: orderItems.name,
  unit: orderItems.unit,
  quantity: orderItems.quantity,
  unitPricePaise: orderItems.unitPricePaise,
  lineSubtotalPaise: orderItems.lineSubtotalPaise,
  lineGstPaise: orderItems.lineGstPaise,
  commissionPaise: orderItems.commissionPaise,
};

export type OrderStatus = (typeof orderStatus.enumValues)[number];

export type EnquiryStatus = (typeof enquiryStatus.enumValues)[number];

export interface SellerEnquiryFilter {
  /** Null for every state. */
  status: EnquiryStatus | null;
  page: number;
  limit: number;
}

export interface SellerShopFilter {
  /** A category slug, or null for everything. */
  category: string | null;
  page: number;
  limit: number;
}

/** One product asked of one seller. A general enquiry is one line with no product. */
export interface EnquiryLine {
  sellerId: string;
  skuCode: string | null;
  productName: string | null;
  unit: string | null;
  quantity: number | null;
}

export type SentEnquiry = Pick<EnquiryLine, 'sellerId' | 'skuCode' | 'productName'> & { id: string };

export type EnquiryOutcome =
  /** `sent` is empty when everything had already been asked. */
  | { ok: true; sent: SentEnquiry[]; alreadyAsked: EnquiryLine[] }
  | { ok: false; reason: 'daily_limit' }
  | { ok: false; reason: 'refused' };

/** How many sends: rows of one buyer at one time are one. */
const SENDS = sql<number>`count(distinct (${materialEnquiries.userId}, ${materialEnquiries.createdAt}))::int`;

/** One product as a seller's card or page shows it: their price, before it becomes a range. */
const SHOP_PRODUCT = {
  skuCode: skus.skuCode,
  name: skus.name,
  brandName: brands.name,
  category: skus.category,
  categoryName: categories.name,
  unit: skus.unit,
  imageUrl: skus.imageUrl,
  inStock: offers.inStock,
  pricePaise: offers.pricePaise,
  gstRateBp: skus.gstRateBp,
};

/** An enquiry as its seller sees it, with the buyer's name and number from their account. */
const SELLER_ENQUIRY = {
  id: materialEnquiries.id,
  createdAt: materialEnquiries.createdAt,
  status: materialEnquiries.status,
  skuCode: materialEnquiries.skuCode,
  productName: materialEnquiries.productName,
  unit: materialEnquiries.unit,
  quantity: materialEnquiries.quantity,
  pincode: materialEnquiries.pincode,
  message: materialEnquiries.message,
  buyerName: users.fullName,
  buyerPhone: users.phone,
};

export interface SellerOrderFilter {
  /** Null for every state. */
  status: OrderStatus | null;
  page: number;
  limit: number;
}

export class OrdersRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** Whether buyers can order materials, rather than only send enquiries. */
  private isOrderingOn() {
    return process.env.MATERIALS_ORDERING?.trim() === 'true';
  }

  /**
   * Whether a seller needs a commission rate to be shown.
   *
   * Only while buyers can order. With ordering off there is nothing to price
   * a commission on: buyers send enquiries, and a head admin's missing rate
   * must not hide an approved shop. Ordering itself still refuses a seller
   * with no rate (`SELLER_NOT_READY`), whatever is listed here.
   */
  private commissionShown() {
    return this.isOrderingOn() ? isNotNull(sellers.commissionBp) : undefined;
  }

  /**
   * The catalogue as it looks from one pincode.
   *
   * Every live product appears. One nobody sells here comes back with a null
   * `offerId` and no price — an enquiry rather than a purchase. It used to be
   * hidden, on the reasoning that a card with no price is a shelf label in
   * front of an empty shelf. That was right while the catalogue was twelve
   * products the platform stocked itself; with six hundred it hides almost the
   * whole range from a buyer who would happily ask for a quote.
   *
   * An offer with no seller is the platform's own stock and reaches everywhere,
   * but only while buyers can order: an enquiry about it would reach nobody, so
   * with ordering off it counts as no offer at all. A seller's offer reaches
   * only the pincodes he registered, and only while he is active — a suspended
   * or disabled seller disappears from every shelf at once, which is the point
   * of taking him off.
   *
   * With no pincode, only the platform's own stock can be priced. Everything
   * else is an enquiry, because with no location there is no way to say which
   * sellers can reach the buyer, and quoting one of their prices would be
   * advertising cement that cannot be delivered.
   */
  async listActiveSkus(pincode: string | null, query: SkuQuery = {}) {
    const ids = await this.productIdsOn(pincode, query);
    if (ids.length === 0) return [];

    const rows = await this.database
      .select(SKU_WITH_OFFER)
      .from(skus)
      .leftJoin(
        offers,
        and(eq(offers.skuId, skus.id), eq(offers.isActive, true), this.buyableHere(offers, pincode)),
      )
      .innerJoin(categories, eq(categories.slug, skus.category))
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .leftJoin(sellers, eq(sellers.id, offers.sellerId))
      .where(inArray(skus.id, ids))
      .orderBy(asc(offers.pricePaise));

    // The products in the order they were chosen, each one's offers cheapest first.
    const place = new Map(ids.map((id, index) => [id, index]));
    return rows.toSorted((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
  }

  /**
   * Whether an offer can actually be bought from here.
   *
   * The seller check is a list of who reaches here, worked out once per query,
   * rather than a join, so that it can sit in the offer's own `ON` clause.
   * That placement is the whole trick: a condition in the `WHERE` would drop
   * the row, taking the product with it, and a product nobody delivers to
   * would vanish instead of becoming an enquiry — which is the behaviour being
   * replaced.
   *
   * While ordering is on, a seller with no commission rate is excluded on purpose. The order
   * service refuses rather than inventing a rate, so pricing his goods would
   * put a number on a card that checkout then rejects. Found by seeding a
   * real seller and being told `SELLER_NOT_READY` after adding his cement to
   * a basket.
   *
   * Takes the offers table as an argument so the same rule can be asked of an
   * alias inside a subquery — the price a product sorts by must come from
   * exactly the offers its card would show.
   */
  private buyableHere(table: { sellerId: AnyPgColumn }, pincode: string | null) {
    const platformStock = this.isOrderingOn() ? isNull(table.sellerId) : sql`false`;
    return pincode === null
      ? platformStock
      : or(
          platformStock,
          inArray(
            table.sellerId,
            this.database
              .select({ id: sellers.id })
              .from(sellers)
              .innerJoin(users, eq(users.id, sellers.userId))
              .innerJoin(sellerPincodes, eq(sellerPincodes.sellerId, sellers.id))
              .where(and(SELLER_OPEN, this.commissionShown(), eq(sellerPincodes.pincode, pincode))),
          ),
        );
  }

  /** Sub-categories and types whose name has a word in it. */
  private shelvesNamed(term: string) {
    return this.database.select({ slug: subcategories.slug }).from(subcategories).where(ilike(subcategories.name, term));
  }

  /**
   * Which products a query matches, judged per product rather than per offer
   * row, so a page of 24 is 24 products.
   *
   * `inStock` means some seller who reaches here has it: a product only an
   * out-of-stock seller lists is left out. Search reads name, brand, category,
   * sub-category, type and code; every word has to be in one of them.
   */
  private productFilter(pincode: string | null, query: SkuQuery) {
    const conditions = [eq(skus.isActive, true)];

    if (query.q) {
      for (const term of searchWords(query.q)) {
        const matches = or(
          ilike(skus.name, term),
          ilike(skus.skuCode, term),
          inArray(skus.brand, this.database.select({ slug: brands.slug }).from(brands).where(ilike(brands.name, term))),
          inArray(
            skus.category,
            this.database.select({ slug: categories.slug }).from(categories).where(ilike(categories.name, term)),
          ),
          inArray(skus.subcategory, this.shelvesNamed(term)),
          inArray(skus.productType, this.shelvesNamed(term)),
        );
        if (matches) conditions.push(matches);
      }
    }
    if (query.category) conditions.push(eq(skus.category, query.category));
    if (query.subcategories && query.subcategories.length > 0) {
      // A key is a sub-category or a type; either way the product is on that shelf.
      const onShelf = or(inArray(skus.subcategory, query.subcategories), inArray(skus.productType, query.subcategories));
      if (onShelf) conditions.push(onShelf);
    }
    if (query.brands && query.brands.length > 0) conditions.push(inArray(skus.brand, query.brands));
    if (query.sellers && query.sellers.length > 0) {
      const sold = alias(offers, 'sold');
      conditions.push(
        exists(
          this.database
            .select({ one: sql`1` })
            .from(sold)
            .where(
              and(
                eq(sold.skuId, skus.id),
                eq(sold.isActive, true),
                inArray(sold.sellerId, query.sellers),
                this.buyableHere(sold, pincode),
              ),
            ),
        ),
      );
    }
    if (query.codes) conditions.push(inArray(skus.skuCode, query.codes.length > 0 ? query.codes : ['']));
    if (query.offerIds) {
      const named = alias(offers, 'named');
      conditions.push(
        exists(
          this.database
            .select({ one: sql`1` })
            .from(named)
            .where(and(eq(named.skuId, skus.id), inArray(named.id, query.offerIds.length > 0 ? query.offerIds : [''])))
        ),
      );
    }
    if (query.minPricePaise !== undefined || query.maxPricePaise !== undefined) {
      const priced = alias(offers, 'priced');
      // The price with GST as a card shows it, so "under ₹400" means what it says.
      const withGst = sql`(${priced.pricePaise} + round(${priced.pricePaise} * ${skus.gstRateBp} / 10000.0))`;
      conditions.push(
        exists(
          this.database
            .select({ one: sql`1` })
            .from(priced)
            .where(
              and(
                eq(priced.skuId, skus.id),
                eq(priced.isActive, true),
                this.buyableHere(priced, pincode),
                query.minPricePaise === undefined ? undefined : sql`${withGst} >= ${query.minPricePaise}`,
                query.maxPricePaise === undefined ? undefined : sql`${withGst} <= ${query.maxPricePaise}`,
              ),
            ),
        ),
      );
    }
    if (query.inStock) {
      const stocked = alias(offers, 'stocked');
      conditions.push(
        exists(
          this.database
            .select({ one: sql`1` })
            .from(stocked)
            .where(
              and(
                eq(stocked.skuId, skus.id),
                eq(stocked.isActive, true),
                eq(stocked.inStock, true),
                this.buyableHere(stocked, pincode),
              ),
            ),
        ),
      );
    }
    return and(...conditions);
  }

  /**
   * For the products with options on a page: each one's name and how many
   * options it has on sale, and every price a seller who reaches here asks
   * for any of them. Two queries for the whole page, however many groups.
   */
  async findGroupSummaries(groupIds: string[], pincode: string | null) {
    if (groupIds.length === 0) return { groups: [], prices: [] };
    const [groups, prices] = await Promise.all([
      this.database
        .select({ id: productGroups.id, name: productGroups.name, optionCount: count(skus.id) })
        .from(productGroups)
        .innerJoin(skus, and(eq(skus.groupId, productGroups.id), eq(skus.isActive, true)))
        .where(and(inArray(productGroups.id, groupIds), eq(productGroups.isActive, true)))
        .groupBy(productGroups.id, productGroups.name),
      this.database
        .select({ groupId: skus.groupId, pricePaise: offers.pricePaise, gstRateBp: skus.gstRateBp })
        .from(offers)
        .innerJoin(skus, eq(skus.id, offers.skuId))
        .where(
          and(
            inArray(skus.groupId, groupIds),
            eq(skus.isActive, true),
            eq(offers.isActive, true),
            this.buyableHere(offers, pincode),
          ),
        ),
    ]);
    return { groups, prices };
  }

  /**
   * The products the query matches, in shelf order, one page of them when it
   * asks for a page. Chosen before the offers are joined.
   *
   * A product has a row per seller pricing it, so a `LIMIT` on the joined
   * rows would cut a product's offers in half at the page edge. Paging the
   * products and joining afterwards keeps every offer with its product.
   *
   * Buyable before enquiry-only, whatever else is asked for: a shop that leads
   * with things nobody can buy looks broken. Then by price when asked, and by
   * category and code otherwise, so a page boundary always falls in one place.
   *
   * On the category shelf an option of a product with options sorts at its
   * group's first code, so the sizes sit side by side and a listing can show
   * them as one card. Anything else sorts at its own code.
   *
   * Cheapest prices and group places are each worked out in one pass over the
   * products that match, never one lookup per product: only 24 of them are
   * shown, but all of them have to be sorted.
   */
  private async productIdsOn(pincode: string | null, query: SkuQuery) {
    const matched = this.database.$with('matched').as(
      this.database
        .select({ id: skus.id, skuCode: skus.skuCode, category: skus.category, groupId: skus.groupId })
        .from(skus)
        .where(this.productFilter(pincode, query)),
    );
    const cheapest = this.database
      .select({ skuId: offers.skuId, price: min(offers.pricePaise).as('price') })
      .from(offers)
      .where(
        and(
          eq(offers.isActive, true),
          this.buyableHere(offers, pincode),
          inArray(offers.skuId, this.database.select({ id: matched.id }).from(matched)),
        ),
      )
      .groupBy(offers.skuId)
      .as('cheapest');
    // Every live option counts here, whether or not it matches the query.
    const firstOption = this.database
      .select({ groupId: skus.groupId, code: min(skus.skuCode).as('code') })
      .from(skus)
      .where(
        and(
          eq(skus.isActive, true),
          inArray(skus.groupId, this.database.select({ id: matched.groupId }).from(matched)),
        ),
      )
      .groupBy(skus.groupId)
      .as('first_option');

    const shelfOrder = {
      relevance: [matched.category, sql`coalesce(${firstOption.code}, ${matched.skuCode})`],
      price_asc: [asc(cheapest.price)],
      price_desc: [desc(cheapest.price)],
    }[query.sort ?? 'relevance'];

    const ordered = this.database
      .with(matched)
      .select({ id: matched.id })
      .from(matched)
      .leftJoin(cheapest, eq(cheapest.skuId, matched.id))
      .leftJoin(firstOption, eq(firstOption.groupId, matched.groupId))
      .orderBy(sql`${cheapest.price} is null`, ...shelfOrder, matched.skuCode);

    const { page } = query;
    const rows = await (page === undefined ? ordered : ordered.limit(page.limit).offset(page.offset));
    return rows.map((row) => row.id);
  }

  /** Every live product's code and when it last changed, most recent first. */
  async listSitemapSkus(limit: number) {
    return this.database
      .select({ skuCode: skus.skuCode, updatedAt: skus.updatedAt })
      .from(skus)
      .where(eq(skus.isActive, true))
      .orderBy(desc(skus.updatedAt), asc(skus.skuCode))
      .limit(limit);
  }

  /** How many products the query matches, for the total a paged client counts from. */
  async countActiveSkus(pincode: string | null = null, query: SkuQuery = {}) {
    return this.database.$count(skus, this.productFilter(pincode, query));
  }

  /**
   * The categories and brands a buyer can narrow to, each with how many cards
   * it would show: the same count as "Showing … of N".
   *
   * Each list is counted with every other filter applied and its own left out,
   * so ticking a brand never makes the other brands read zero. With
   * `allBrands`, brands are counted across every category, for "show only
   * this category's brands" turned off.
   */
  async catalogueFacets(pincode: string | null, query: SkuQuery, { allBrands = false } = {}) {
    const card = sql<number>`count(distinct coalesce(${productGroups.id}, ${skus.id}))`.mapWith(Number);
    const activeGroup = and(eq(productGroups.id, skus.groupId), eq(productGroups.isActive, true));
    const { category: _category, brands: _brands, subcategories: _subcategories, ...rest } = query;

    const categoryFilters = this.productFilter(pincode, { ...rest, ...(query.brands ? { brands: query.brands } : {}) });
    // One after another: at once, a single visitor's filters would hold every
    // database connection this process has.
    // Every live category, as GoBuildMart lists them all: one with nothing
    // matching yet reads 0 rather than vanishing. The products join with the
    // filters in its ON clause, so a category with none still has its row.
    const categoryRows = await this.database
      .select({ slug: categories.slug, name: categories.name, count: card })
      .from(categories)
      .leftJoin(skus, and(eq(skus.category, categories.slug), categoryFilters))
      .leftJoin(productGroups, activeGroup)
      .where(eq(categories.isActive, true))
      .groupBy(categories.slug, categories.name, categories.sortOrder)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    // Every live sub-category the same way, counted under the other filters,
    // not its own and not the category's.
    const subcategoryRows = await this.database
      .select({ slug: subcategories.slug, name: subcategories.name, categorySlug: subcategories.categorySlug, count: card })
      .from(subcategories)
      .leftJoin(skus, and(eq(skus.subcategory, subcategories.slug), categoryFilters))
      .leftJoin(productGroups, activeGroup)
      .where(and(eq(subcategories.isActive, true), isNull(subcategories.parentSlug)))
      .groupBy(subcategories.slug, subcategories.name, subcategories.categorySlug, subcategories.sortOrder)
      .orderBy(asc(subcategories.sortOrder), asc(subcategories.name));
    // And every live type inside them.
    const typeRows = await this.database
      .select({ slug: subcategories.slug, name: subcategories.name, parentSlug: subcategories.parentSlug, count: card })
      .from(subcategories)
      .leftJoin(skus, and(eq(skus.productType, subcategories.slug), categoryFilters))
      .leftJoin(productGroups, activeGroup)
      .where(and(eq(subcategories.isActive, true), isNotNull(subcategories.parentSlug)))
      .groupBy(subcategories.slug, subcategories.name, subcategories.parentSlug, subcategories.sortOrder)
      .orderBy(asc(subcategories.sortOrder), asc(subcategories.name));
    const brandRows = await this.database
      .select({ slug: brands.slug, name: brands.name, count: card })
      .from(skus)
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .leftJoin(productGroups, activeGroup)
      .where(
        this.productFilter(pincode, {
          ...rest,
          ...(query.category && !allBrands ? { category: query.category } : {}),
          ...(query.subcategories && !allBrands ? { subcategories: query.subcategories } : {}),
        }),
      )
      .groupBy(brands.slug, brands.name)
      .orderBy(desc(card), asc(brands.name));
    // The sellers who serve here (GoBuildMart's "Vendor" filter), each
    // counted under every other filter but its own.
    const sellerRows = await this.database
      .select({ id: sellers.id, name: sellers.businessName, count: card })
      .from(offers)
      .innerJoin(sellers, eq(sellers.id, offers.sellerId))
      .innerJoin(skus, eq(skus.id, offers.skuId))
      .leftJoin(productGroups, activeGroup)
      .where(
        and(
          eq(offers.isActive, true),
          this.buyableHere(offers, pincode),
          this.productFilter(pincode, { ...query, sellers: undefined }),
        ),
      )
      .groupBy(sellers.id, sellers.businessName)
      .orderBy(desc(card), asc(sellers.businessName));
    return {
      categories: categoryRows.map((category) => ({
        ...category,
        subcategories: subcategoryRows
          .filter((sub) => sub.categorySlug === category.slug)
          .map(({ slug, name, count }) => ({
            slug,
            name,
            count,
            subcategories: typeRows
              .filter((type) => type.parentSlug === slug)
              .map((type) => ({ slug: type.slug, name: type.name, count: type.count })),
          })),
      })),
      brands: brandRows,
      sellers: sellerRows,
    };
  }

  /**
   * How many cards the matching products make: every option of a product
   * with options counts once, the way the listing shows them. A group that is
   * switched off counts its options one by one, as they are then shown.
   */
  async countActiveCards(pincode: string | null = null, query: SkuQuery = {}) {
    const [row] = await this.database
      .select({
        cards: sql<number>`count(distinct coalesce(${productGroups.id}, ${skus.id}))`.mapWith(Number),
      })
      .from(skus)
      .leftJoin(productGroups, and(eq(productGroups.id, skus.groupId), eq(productGroups.isActive, true)))
      .where(this.productFilter(pincode, query));
    return row?.cards ?? 0;
  }

  /**
   * The rows an order will be priced from, addressed by offer.
   *
   * Only live offers on live products from sellers who are not suspended or
   * disabled, so a withdrawn id simply goes missing and the service refuses
   * the order rather than billing for something nobody is selling any more.
   *
   * `commissionBp` comes back with them because it has to be snapshotted onto
   * the line at the moment of sale — reading it later would let a rate change
   * rewrite what a seller earned last month.
   */
  async findOffersForPricing(offerIds: string[]) {
    if (offerIds.length === 0) return [];
    return this.database
      .select({ ...SKU_WITH_OFFER, commissionBp: sellers.commissionBp })
      .from(skus)
      .innerJoin(offers, eq(offers.skuId, skus.id))
      .innerJoin(categories, eq(categories.slug, skus.category))
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .leftJoin(sellers, eq(sellers.id, offers.sellerId))
      .leftJoin(users, eq(users.id, sellers.userId))
      .where(
        and(
          inArray(offers.id, offerIds),
          eq(skus.isActive, true),
          eq(offers.isActive, true),
          // Platform stock has no seller to be suspended.
          or(isNull(offers.sellerId), SELLER_OPEN),
        ),
      );
  }

  /**
   * A seller's delivery terms, and whether he reaches this address.
   *
   * Both in one query because they are one question at checkout: what does
   * delivery cost, and can he even get there. Asking separately invites a
   * caller to check one and forget the other.
   */
  async findSellerTerms(sellerId: string, pincode: string) {
    const [row] = await this.database
      .select({
        businessName: sellers.businessName,
        deliveryFeePaise: sellers.deliveryFeePaise,
        freeAbovePaise: sellers.freeAbovePaise,
        servesPincode: exists(
          this.database
            .select({ one: sql`1` })
            .from(sellerPincodes)
            .where(
              and(eq(sellerPincodes.sellerId, sellerId), eq(sellerPincodes.pincode, pincode)),
            ),
        ),
      })
      .from(sellers)
      .innerJoin(users, eq(users.id, sellers.userId))
      .where(and(eq(sellers.id, sellerId), SELLER_OPEN));

    return row ?? null;
  }

  /**
   * Writes the order and its lines together.
   *
   * In one transaction because a half-written order is worse than none: an
   * order row with no lines is a charge with nothing to deliver, and lines with
   * no order are unreachable. The database also checks the arithmetic on both
   * tables as they are written.
   *
   * The buyer's row is share-locked first. Account deletion locks it for
   * update, so an order placed at that moment either lands before the
   * deletion looks at orders, or waits and finds the account deleted.
   */
  async create(input: NewOrder) {
    return this.database.transaction(async (tx) => {
      const [buyer] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, input.userId), isNull(users.disabledAt)))
        .for('share');
      if (!buyer) throw new ConflictError('ACCOUNT_DELETED', 'This account has been deleted.');

      const order = await withFreshCode('BNB', async (orderCode) => {
        const [row] = await tx
          .insert(orders)
          .values({
            orderCode,
            userId: input.userId,
            deliveryName: input.deliveryName,
            deliveryPhone: input.deliveryPhone,
            deliveryPincode: input.deliveryPincode,
            deliveryAddress: input.deliveryAddress,
            deliverySlot: input.deliverySlot,
            sellerId: input.sellerId,
            subtotalPaise: BigInt(input.subtotalPaise),
            gstPaise: BigInt(input.gstPaise),
            deliveryPaise: BigInt(input.deliveryPaise),
            totalPaise: BigInt(input.totalPaise),
            idempotencyKey: input.idempotencyKey ?? null,
          })
          .onConflictDoNothing({ target: orders.orderCode })
          .returning(RETURN_ORDER);
        return row;
      });

      const items = await tx
        .insert(orderItems)
        .values(
          input.items.map((item) => ({
            orderId: order.id,
            skuId: item.skuId,
            offerId: item.offerId,
            sellerId: item.sellerId,
            skuCode: item.skuCode,
            name: item.name,
            unit: item.unit,
            unitPricePaise: BigInt(item.unitPricePaise),
            gstRateBp: item.gstRateBp,
            quantity: item.quantity,
            lineSubtotalPaise: BigInt(item.lineSubtotalPaise),
            lineGstPaise: BigInt(item.lineGstPaise),
            commissionBp: item.commissionBp,
            commissionPaise: BigInt(item.commissionPaise),
          })),
        )
        .returning(SELECT_ITEM);

      return { ...order, items };
    });
  }

  /**
   * Records the gateway order this one will be collected against — only if
   * the order still carries `replacing`, the gateway order the caller saw.
   *
   * Two "Pay" presses at once would otherwise each open a gateway order, and
   * the second would overwrite the first: a payment made in the first window
   * would then match no order. The loser gets null and opens nothing.
   */
  async attachGatewayOrder(
    orderId: string,
    userId: string,
    gatewayOrderId: string,
    replacing: string | null,
  ) {
    const [row] = await this.database
      .update(orders)
      .set({ gatewayOrderId, paymentStatus: 'pending', updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.userId, userId),
          // Never reopen a paid order, even one paid a moment ago, nor a
          // cancelled one, even one cancelled a moment ago.
          eq(orders.status, 'placed'),
          inArray(orders.paymentStatus, ['unpaid', 'pending']),
          replacing === null
            ? isNull(orders.gatewayOrderId)
            : eq(orders.gatewayOrderId, replacing),
        ),
      )
      .returning(RETURN_ORDER);

    return row ?? null;
  }

  /**
   * Gateway orders opened between `newerThan` and `olderThan` and still unpaid:
   * the ones to ask the gateway about. A random handful, not the oldest: an
   * abandoned checkout stays pending for days, and oldest-first would ask about
   * the same abandoned ones every run while a paid one behind them waited.
   */
  async listAwaitingPayment(olderThan: Date, newerThan: Date, limit: number): Promise<string[]> {
    const rows = await this.database
      .select({ gatewayOrderId: orders.gatewayOrderId })
      .from(orders)
      .where(
        and(
          eq(orders.paymentStatus, 'pending'),
          isNotNull(orders.gatewayOrderId),
          lt(orders.updatedAt, olderThan),
          gt(orders.updatedAt, newerThan),
        ),
      )
      .orderBy(sql`random()`)
      .limit(limit);

    return rows.flatMap((row) => (row.gatewayOrderId ? [row.gatewayOrderId] : []));
  }

  /**
   * Marks an order paid.
   *
   * Scoped to the order that actually opened this gateway order, and refuses
   * one already settled. The gateway can deliver the same success more than once —
   * a retried callback, a webhook arriving beside it — and an order that can be
   * paid twice is an order that can be refunded twice.
   */
  /**
   * Marks the order paid, and records what the seller is owed for it.
   *
   * Both in one transaction. A payment that settled without a ledger entry is
   * a seller who was never told he earned anything, and nothing afterwards can
   * tell that apart from an order that genuinely owed nobody.
   *
   * Written on payment rather than on placement: a seller shown money for an
   * order nobody has paid for will ask for it, and being told the figure was
   * provisional is worse than never showing it.
   *
   * The platform's own stock writes nothing — there is nobody to owe. So does
   * a second call for the same order: the `where` only matches a pending
   * payment, and a unique index refuses a second sale entry even if it did.
   */
  async markPaid(
    gatewayOrderId: string,
    gatewayPaymentId: string,
    /**
     * What the gateway says was paid. Only an order whose total is exactly this
     * is marked paid: a payment for less than the order is not the order paid.
     */
    amountPaise: number,
    /**
     * Runs inside this transaction, after the duplicate-payment guard — so it
     * runs once per real payment, and rolls back with it. The orders module
     * does not know what it does; the service passes in the notifications.
     */
    alsoInTransaction?: (tx: Executor, audience: OrderAudience) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({
          paymentStatus: 'paid',
          gatewayPaymentId,
          paidAt: new Date(),
          status: 'confirmed',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(orders.gatewayOrderId, gatewayOrderId),
            eq(orders.paymentStatus, 'pending'),
            // A cancelled order is never paid. Money for one is logged by
            // the service so someone refunds it.
            eq(orders.status, 'placed'),
            eq(orders.totalPaise, BigInt(amountPaise)),
          ),
        )
        .returning(RETURN_ORDER);

      // Nothing matched: the payment was already recorded, or this is a
      // webhook arriving twice. Nothing below should run again — least of all
      // taking the stock down a second time.
      if (row === undefined) return null;

      /**
       * Stock comes down here, at payment, not when the order was placed.
       *
       * An abandoned basket must never hold stock: orders cannot be cancelled,
       * so nothing would ever give it back. Taking it at payment means a
       * checkout somebody walked away from costs the seller nothing.
       *
       * Only offers that keep a count are touched — a null `stock_qty` is a
       * seller who does not count, not a seller with none.
       *
       * `greatest(0, …)` rather than a bare subtraction: two customers can pay
       * for the last bag seconds apart, and the second payment must not fail
       * after the money is taken. It clamps, marks the offer out of stock, and
       * leaves somebody a phone call to make — which is the real-world answer
       * to overselling, and better than a refund the customer did not ask for.
       */
      await tx.execute(sql`
        update catalogue.offers as o
           set stock_qty = greatest(0, o.stock_qty - i.quantity),
               in_stock  = greatest(0, o.stock_qty - i.quantity) > 0,
               updated_at = now()
          from orders.order_items as i
         where i.order_id = ${row.id}
           and i.offer_id = o.id
           and o.stock_qty is not null
      `);

      if (alsoInTransaction) await alsoInTransaction(tx, await orderAudience(tx, row.id));

      if (row.sellerId === null) return row;

      const [kept] = await tx
        .select({
          commissionPaise: sql<string>`coalesce(sum(${orderItems.commissionPaise}), 0)`,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, row.id));

      const grossPaise = BigInt(row.totalPaise);
      const commissionPaise = BigInt(kept?.commissionPaise ?? 0);

      await tx.insert(ledgerEntries).values({
        sellerId: row.sellerId,
        entryType: 'sale',
        // Everything the customer paid, less the platform's cut. The delivery
        // charge is in there because it is the seller's own charge, and the
        // GST because the seller is the supplier who remits it.
        amountPaise: grossPaise - commissionPaise,
        grossPaise,
        commissionPaise,
        orderId: row.id,
        note: `Order ${row.orderCode}`,
      });

      return row;
    });
  }

  /**
   * Cancels an order nobody has paid for.
   *
   * Compare-and-set: only a placed, unpaid order still on the gateway order
   * the caller checked. A payment recorded, or a new "Pay" opened, since that
   * check makes this match nothing, and the caller looks again.
   *
   * The payment status goes back to `unpaid`, so the reconciler, which only
   * asks about `pending`, stops asking. No stock comes back: it is only taken
   * at payment.
   */
  async cancelUnpaid(
    orderId: string,
    gatewayOrderId: string | null,
    /**
     * Runs inside this transaction, only when this call cancelled the order:
     * a cancel that loses a race runs nothing, and a failure here leaves the
     * order uncancelled. The service passes in the notification.
     */
    alsoInTransaction?: (tx: Executor, audience: OrderAudience) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({ paymentStatus: 'unpaid', status: 'cancelled', updatedAt: new Date() })
        .where(
          and(
            eq(orders.id, orderId),
            eq(orders.status, 'placed'),
            inArray(orders.paymentStatus, ['unpaid', 'pending']),
            gatewayOrderId === null
              ? isNull(orders.gatewayOrderId)
              : eq(orders.gatewayOrderId, gatewayOrderId),
          ),
        )
        .returning(RETURN_ORDER);

      if (row === undefined) return null;
      if (alsoInTransaction) await alsoInTransaction(tx, await orderAudience(tx, row.id));
      return row;
    });
  }

  /** Unpaid orders placed before `placedBefore`, oldest first: the ones to expire. */
  async listStaleUnpaid(placedBefore: Date, limit: number) {
    return this.database
      .select({
        id: orders.id,
        gatewayOrderId: orders.gatewayOrderId,
        orderCode: orders.orderCode,
        paymentStatus: orders.paymentStatus,
      })
      .from(orders)
      .where(
        and(
          eq(orders.status, 'placed'),
          inArray(orders.paymentStatus, ['unpaid', 'pending']),
          lt(orders.placedAt, placedBefore),
        ),
      )
      .orderBy(asc(orders.placedAt))
      .limit(limit);
  }

  /**
   * Cancelled, never-paid orders that had a Cashfree order, cancelled since
   * `newerThan`, and with no payment already held on that Cashfree order:
   * money paid on one after its cancel is found here even if the webhook never
   * came. One held on an earlier attempt does not hide the latest one.
   *
   * ponytail: a random sample each run, so a burst of cancels can't hide an
   * older one for good; a per-order "last checked" time if Cashfree's rate
   * limit ever pinches.
   */
  async listRecentlyCancelled(newerThan: Date, limit: number): Promise<string[]> {
    const rows = await this.database
      .select({ gatewayOrderId: orders.gatewayOrderId })
      .from(orders)
      .where(
        and(
          eq(orders.status, 'cancelled'),
          inArray(orders.paymentStatus, ['unpaid', 'pending']),
          isNotNull(orders.gatewayOrderId),
          gt(orders.updatedAt, newerThan),
          sql`not exists (select 1 from orders.unapplied_payments u where u.gateway_order_id = ${orders.gatewayOrderId})`,
        ),
      )
      .orderBy(sql`random()`)
      .limit(limit);

    return rows.flatMap((row) => (row.gatewayOrderId ? [row.gatewayOrderId] : []));
  }

  /** Which order a gateway order belongs to, and where it stands. */
  async findByGatewayOrder(gatewayOrderId: string) {
    const [row] = await this.database
      .select({ orderCode: orders.orderCode, status: orders.status })
      .from(orders)
      .where(eq(orders.gatewayOrderId, gatewayOrderId))
      .limit(1);

    return row ?? null;
  }

  async findByIdForUser(orderId: string, userId: string) {
    const [row] = await this.database
      .select(SELECT_ORDER)
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    return row ?? null;
  }

  /**
   * One page of the orders placed with a seller, newest first, with how many
   * sit in each state whatever the filter.
   *
   * Selects no buyer name, phone or address. The platform delivers, so the
   * seller needs what to pack and when; a column left out here cannot leak
   * through any serializer above it.
   *
   * The page's lines come back in one query, commission included, and its
   * completed refunds in another, rather than one query per order.
   */
  async listForSeller(sellerId: string, filter: SellerOrderFilter) {
    const mine = eq(orders.sellerId, sellerId);
    const where = filter.status === null ? mine : and(mine, eq(orders.status, filter.status));

    const [rows, totals, counts] = await Promise.all([
      this.database
        .select(SELLER_ORDER)
        .from(orders)
        .where(where)
        .orderBy(desc(orders.placedAt))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit),
      this.database
        .select({ total: sql<number>`count(*)::int` })
        .from(orders)
        .where(where),
      this.database
        .select({ status: orders.status, count: sql<number>`count(*)::int` })
        .from(orders)
        .where(mine)
        .groupBy(orders.status),
    ]);

    const ids = rows.map((row) => row.id);
    const [items, refunded] =
      rows.length === 0
        ? [[], new Map<string, number>()]
        : await Promise.all([
            this.database
              .select(SELLER_ORDER_ITEM)
              .from(orderItems)
              .where(inArray(orderItems.orderId, ids)),
            this.refundedPaise(ids),
          ]);

    return {
      rows: rows.map((row) => ({
        ...row,
        items: items.filter((item) => item.orderId === row.id),
        refundedPaise: refunded.get(row.id) ?? 0,
      })),
      total: totals[0]?.total ?? 0,
      counts,
    };
  }

  /**
   * A seller who could sell to this pincode right now: active, account not
   * disabled, a commission rate set (while ordering is on), and this pincode registered. The same
   * rule the shelf prices by, so a seller shown here is one an enquiry can
   * reach. Needs `users` joined, for the disabled check.
   */
  private sellerOpenHere(pincode: string) {
    return and(
      SELLER_OPEN,
      this.commissionShown(),
      exists(
        this.database
          .select({ one: sql`1` })
          .from(sellerPincodes)
          .where(and(eq(sellerPincodes.sellerId, sellers.id), eq(sellerPincodes.pincode, pincode))),
      ),
    );
  }

  /** A seller's live products: an active offer on an active product. */
  private liveOffersOf(sellerIds: string[]) {
    return and(inArray(offers.sellerId, sellerIds), eq(offers.isActive, true), eq(skus.isActive, true));
  }

  /**
   * The sellers who deliver to this pincode, most products first, with their
   * busiest categories and three in-stock products each.
   *
   * Three queries whatever the number of sellers — the sellers with their
   * counts, their categories, then their top three products ranked inside
   * Postgres — never one per seller.
   */
  async listSellersNearby(pincode: string, limit = 12) {
    const productCount = count(offers.id);
    const found = await this.database
      .select({ id: sellers.id, businessName: sellers.businessName, productCount })
      .from(sellers)
      .innerJoin(users, eq(users.id, sellers.userId))
      .innerJoin(offers, and(eq(offers.sellerId, sellers.id), eq(offers.isActive, true)))
      .innerJoin(skus, and(eq(skus.id, offers.skuId), eq(skus.isActive, true)))
      .where(this.sellerOpenHere(pincode))
      .groupBy(sellers.id, sellers.businessName)
      .orderBy(desc(productCount), asc(sellers.businessName))
      .limit(limit);

    if (found.length === 0) return [];
    const sellerIds = found.map((seller) => seller.id);

    // Inside a subquery every column needs its own name: product, brand and
    // category are all called `name`.
    const ranked = this.database
      .select({
        ...SHOP_PRODUCT,
        brandName: sql<string>`${brands.name}`.as('brand_name'),
        categoryName: sql<string>`${categories.name}`.as('category_name'),
        sellerId: offers.sellerId,
        rank: sql<number>`row_number() over (partition by ${offers.sellerId} order by ${skus.ratingCount} desc, ${offers.pricePaise} asc, ${skus.skuCode} asc)`.as(
          'rank',
        ),
      })
      .from(offers)
      .innerJoin(skus, eq(skus.id, offers.skuId))
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .innerJoin(categories, eq(categories.slug, skus.category))
      .where(and(this.liveOffersOf(sellerIds), eq(offers.inStock, true)))
      .as('ranked');

    const [categoryRows, productRows] = await Promise.all([
      this.sellerCategories(sellerIds),
      this.database.select().from(ranked).where(lte(ranked.rank, 3)).orderBy(asc(ranked.rank)),
    ]);

    return found.map((seller) => ({
      ...seller,
      productCount: Number(seller.productCount),
      categories: categoryRows.filter((row) => row.sellerId === seller.id).slice(0, 3),
      products: productRows.filter((row) => row.sellerId === seller.id),
    }));
  }

  /** Each seller's categories with a live-product count each, most first. */
  private async sellerCategories(sellerIds: string[]) {
    const products = count(offers.id);
    const rows = await this.database
      .select({ sellerId: offers.sellerId, slug: categories.slug, name: categories.name, products })
      .from(offers)
      .innerJoin(skus, eq(skus.id, offers.skuId))
      .innerJoin(categories, eq(categories.slug, skus.category))
      .where(this.liveOffersOf(sellerIds))
      .groupBy(offers.sellerId, categories.slug, categories.name, categories.sortOrder)
      .orderBy(desc(products), asc(categories.sortOrder), asc(categories.name));

    return rows.map((row) => ({
      sellerId: row.sellerId,
      slug: row.slug,
      name: row.name,
      productCount: Number(row.products),
    }));
  }

  /** The seller, when they can sell to this pincode right now; null otherwise. */
  async findSellerHere(sellerId: string, pincode: string) {
    const [row] = await this.database
      .select({ id: sellers.id, businessName: sellers.businessName, userId: sellers.userId })
      .from(sellers)
      .innerJoin(users, eq(users.id, sellers.userId))
      .where(and(eq(sellers.id, sellerId), this.sellerOpenHere(pincode)))
      .limit(1);
    return row ?? null;
  }

  /** Whether there is such a seller, wherever they serve and whether or not they can sell now. */
  async sellerExists(sellerId: string): Promise<boolean> {
    const [row] = await this.database.select({ id: sellers.id }).from(sellers).where(eq(sellers.id, sellerId)).limit(1);
    return row !== undefined;
  }

  /**
   * One page of everything a seller sells, in stock first, then in the
   * catalogue's category order. With the seller's categories for the filters.
   */
  async listSellerShop(sellerId: string, filter: SellerShopFilter) {
    const live = this.liveOffersOf([sellerId]);
    const matching = filter.category === null ? live : and(live, eq(skus.category, filter.category));

    const [items, [counted], sellerCategories] = await Promise.all([
      this.database
        .select(SHOP_PRODUCT)
        .from(offers)
        .innerJoin(skus, eq(skus.id, offers.skuId))
        .innerJoin(brands, eq(brands.slug, skus.brand))
        .innerJoin(categories, eq(categories.slug, skus.category))
        .where(matching)
        .orderBy(desc(offers.inStock), asc(categories.sortOrder), asc(skus.name), asc(skus.skuCode))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit),
      this.database
        .select({ total: count(offers.id) })
        .from(offers)
        .innerJoin(skus, eq(skus.id, offers.skuId))
        .where(matching),
      this.sellerCategories([sellerId]),
    ]);

    return { items, total: Number(counted?.total ?? 0), categories: sellerCategories };
  }

  /** The sellers near this pincode who sell this product, in stock first. Names only. */
  /**
   * Each seller here who sells it, with their own price, stock and dispatch
   * time: in stock first, then cheapest first, as GoBuildMart lists them.
   */
  async listSellersStocking(skuCode: string, pincode: string, limit = 20) {
    return this.database
      .select({
        id: sellers.id,
        businessName: sellers.businessName,
        inStock: offers.inStock,
        pricePaise: offers.pricePaise,
        stockQty: offers.stockQty,
        dispatchDays: offers.dispatchDays,
      })
      .from(offers)
      .innerJoin(skus, and(eq(skus.id, offers.skuId), eq(skus.skuCode, skuCode), eq(skus.isActive, true)))
      .innerJoin(sellers, eq(sellers.id, offers.sellerId))
      .innerJoin(users, eq(users.id, sellers.userId))
      .where(and(eq(offers.isActive, true), this.sellerOpenHere(pincode)))
      .orderBy(desc(offers.inStock), asc(offers.pricePaise), asc(sellers.businessName))
      .limit(limit);
  }

  /**
   * The product with options this product is one of, and its live options.
   * Null when it is not an option of anything, or that product is retired.
   */
  async findProductOptions(skuCode: string) {
    const [own] = await this.database
      .select({ groupId: skus.groupId, name: productGroups.name, optionNames: productGroups.optionNames })
      .from(skus)
      .innerJoin(productGroups, and(eq(productGroups.id, skus.groupId), eq(productGroups.isActive, true)))
      .where(and(eq(skus.skuCode, skuCode), eq(skus.isActive, true)))
      .limit(1);
    if (!own?.groupId) return null;

    const options = await this.database
      .select({ skuCode: skus.skuCode, values: skus.optionValues })
      .from(skus)
      .where(and(eq(skus.groupId, own.groupId), eq(skus.isActive, true)))
      .orderBy(asc(skus.skuCode));
    return { name: own.name, optionNames: own.optionNames, options };
  }

  /** A live product by code, as an enquiry names it. */
  async findLiveSku(skuCode: string) {
    const [row] = await this.database
      .select({ skuCode: skus.skuCode, name: skus.name, unit: skus.unit })
      .from(skus)
      .where(and(eq(skus.skuCode, skuCode), eq(skus.isActive, true)))
      .limit(1);
    return row ?? null;
  }

  /**
   * Which of these sellers an enquiry can go to: each must sell to this
   * pincode right now and, when a product is named, have a live offer on it.
   * The caller refuses the enquiry if any is missing.
   */
  async findEnquiryTargets(sellerIds: string[], pincode: string, skuCode: string | null) {
    if (sellerIds.length === 0) return [];
    const sellsIt =
      skuCode === null
        ? undefined
        : exists(
            this.database
              .select({ one: sql`1` })
              .from(offers)
              .innerJoin(skus, eq(skus.id, offers.skuId))
              .where(
                and(
                  eq(offers.sellerId, sellers.id),
                  eq(offers.isActive, true),
                  eq(skus.isActive, true),
                  eq(skus.skuCode, skuCode),
                ),
              ),
          );

    return this.database
      .select({ id: sellers.id, businessName: sellers.businessName, userId: sellers.userId })
      .from(sellers)
      .innerJoin(users, eq(users.id, sellers.userId))
      .where(and(inArray(sellers.id, sellerIds), this.sellerOpenHere(pincode), sellsIt));
  }

  /**
   * Records one send: a row for each line not asked of that shop lately.
   *
   * In one transaction with the buyer's row locked, which is the only thing
   * that stops two taps at once sending twice or passing the day's limits.
   * `onSent` runs inside it for the shops' notifications, so a rolled-back
   * enquiry takes them with it.
   */
  async sendMaterialEnquiries(input: {
    userId: string;
    lines: EnquiryLine[];
    pincode: string;
    message: string | null;
    /** Shops a day, a shop counting once for each send that reached it. */
    dailyCap: number;
    /** Product rows a day. */
    rowCap: number;
    since: Date;
    repeatSince: Date;
    /** Sellers who may not be sent anything new. */
    refuse?: string[];
    onSent?: (tx: Executor, sent: SentEnquiry[]) => Promise<unknown>;
  }): Promise<EnquiryOutcome> {
    return this.database.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, input.userId)).for('update').limit(1);

      const recent = await tx
        .select({ sellerId: materialEnquiries.sellerId, skuCode: materialEnquiries.skuCode })
        .from(materialEnquiries)
        .where(
          and(
            eq(materialEnquiries.userId, input.userId),
            inArray(materialEnquiries.sellerId, [...new Set(input.lines.map((line) => line.sellerId))]),
            gte(materialEnquiries.createdAt, input.repeatSince),
          ),
        );
      const key = (row: { sellerId: string; skuCode: string | null }) => `${row.sellerId} ${row.skuCode ?? ''}`;
      const asked = new Set(recent.map(key));
      const alreadyAsked = input.lines.filter((line) => asked.has(key(line)));
      const fresh = input.lines.filter((line) => !asked.has(key(line)));
      if (fresh.length === 0) return { ok: true as const, sent: [], alreadyAsked };
      // After "already asked", which keeps its answer, and for the whole request.
      if (fresh.some((line) => input.refuse?.includes(line.sellerId))) {
        return { ok: false as const, reason: 'refused' as const };
      }

      const [counted] = await tx
        .select({
          shops: sql<number>`count(distinct (${materialEnquiries.sellerId}, ${materialEnquiries.createdAt}))::int`,
          rows: sql<number>`count(*)::int`,
        })
        .from(materialEnquiries)
        .where(and(eq(materialEnquiries.userId, input.userId), gte(materialEnquiries.createdAt, input.since)));
      const shops = new Set(fresh.map((line) => line.sellerId)).size;
      if ((counted?.shops ?? 0) + shops > input.dailyCap || (counted?.rows ?? 0) + fresh.length > input.rowCap) {
        return { ok: false as const, reason: 'daily_limit' as const };
      }

      const sent = await tx
        .insert(materialEnquiries)
        .values(
          fresh.map((line) => ({ ...line, userId: input.userId, pincode: input.pincode, message: input.message })),
        )
        .returning({
          id: materialEnquiries.id,
          sellerId: materialEnquiries.sellerId,
          skuCode: materialEnquiries.skuCode,
          productName: materialEnquiries.productName,
        });

      await input.onSent?.(tx, sent);
      return { ok: true as const, sent, alreadyAsked };
    });
  }

  /** What each of these sellers sells among these products, named as the catalogue has it now. */
  async listLiveOffers(sellerIds: string[], skuCodes: string[]) {
    return this.database
      .select({ sellerId: offers.sellerId, skuCode: skus.skuCode, productName: skus.name, unit: skus.unit })
      .from(offers)
      .innerJoin(skus, eq(skus.id, offers.skuId))
      .where(and(this.liveOffersOf(sellerIds), inArray(skus.skuCode, skuCodes)));
  }

  /**
   * One page of a seller's enquiries, newest first, with how many are still
   * new. A send is one buyer and one time: the page and both counts go by
   * send, and a send is never split over two pages.
   */
  async listSellerEnquiries(sellerId: string, filter: SellerEnquiryFilter) {
    const mine = eq(materialEnquiries.sellerId, sellerId);
    const matching = filter.status === null ? mine : and(mine, eq(materialEnquiries.status, filter.status));
    const sends = this.database
      .select({ userId: materialEnquiries.userId, createdAt: materialEnquiries.createdAt })
      .from(materialEnquiries)
      .where(matching)
      .groupBy(materialEnquiries.userId, materialEnquiries.createdAt)
      .orderBy(desc(materialEnquiries.createdAt), desc(materialEnquiries.userId))
      .limit(filter.limit)
      .offset((filter.page - 1) * filter.limit)
      .as('sends');

    const [items, [counted], [fresh]] = await Promise.all([
      this.database
        .select(SELLER_ENQUIRY)
        .from(materialEnquiries)
        .innerJoin(users, eq(users.id, materialEnquiries.userId))
        // Matched in SQL: a JavaScript date would drop the microseconds.
        .innerJoin(
          sends,
          and(eq(sends.userId, materialEnquiries.userId), eq(sends.createdAt, materialEnquiries.createdAt)),
        )
        .where(matching)
        .orderBy(
          desc(materialEnquiries.createdAt),
          desc(materialEnquiries.userId),
          desc(materialEnquiries.id),
        ),
      this.database.select({ total: SENDS }).from(materialEnquiries).where(matching),
      this.database
        .select({ total: SENDS })
        .from(materialEnquiries)
        .where(and(mine, eq(materialEnquiries.status, 'new'))),
    ]);

    return { items, total: counted?.total ?? 0, newCount: fresh?.total ?? 0 };
  }

  /**
   * One page of a buyer's enquiries. One press of Send is one row per shop, all
   * stamped by the same transaction, so the page is cut on those groups here.
   * Grouped in SQL: a JavaScript date would drop the microseconds.
   */
  async listBuyerEnquiries(userId: string, page: number, limit: number) {
    const mine = eq(materialEnquiries.userId, userId);
    const groupId = sql<string>`min(${materialEnquiries.id}::text)`;
    const [items, [counted]] = await Promise.all([
      this.database
        .select({
          id: groupId,
          createdAt: materialEnquiries.createdAt,
          skuCode: materialEnquiries.skuCode,
          productName: materialEnquiries.productName,
          imageUrl: skus.imageUrl,
          unit: materialEnquiries.unit,
          quantity: materialEnquiries.quantity,
          pincode: materialEnquiries.pincode,
          message: materialEnquiries.message,
          sellers: sql<{ sellerId: string; businessName: string }[]>`json_agg(
            json_build_object('sellerId', ${sellers.id}, 'businessName', ${sellers.businessName})
            order by ${sellers.businessName}, ${sellers.id})`,
        })
        .from(materialEnquiries)
        .innerJoin(sellers, eq(sellers.id, materialEnquiries.sellerId))
        .leftJoin(skus, and(eq(skus.skuCode, materialEnquiries.skuCode), eq(skus.isActive, true)))
        .where(mine)
        .groupBy(
          materialEnquiries.createdAt,
          materialEnquiries.skuCode,
          materialEnquiries.productName,
          materialEnquiries.unit,
          materialEnquiries.quantity,
          materialEnquiries.pincode,
          materialEnquiries.message,
          skus.imageUrl,
        )
        .orderBy(desc(materialEnquiries.createdAt), desc(groupId))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database
        // The items above, counted: one for each product of each send.
        .select({
          total: sql<number>`count(distinct (${materialEnquiries.createdAt}, ${materialEnquiries.skuCode}))::int`,
        })
        .from(materialEnquiries)
        .where(mine),
    ]);

    return { items, total: counted?.total ?? 0 };
  }

  /** How many enquiries each seller has yet to call back, and since when. Only sellers with one. */
  async countNewEnquiriesBySeller() {
    return this.database
      .select({
        sellerId: materialEnquiries.sellerId,
        total: SENDS,
        oldestAt: min(materialEnquiries.createdAt),
      })
      .from(materialEnquiries)
      .where(eq(materialEnquiries.status, 'new'))
      .groupBy(materialEnquiries.sellerId);
  }

  /**
   * Sets the status of everything in the same send as this enquiry, since it
   * is one call, and only if it is this seller's. Null when it is not.
   */
  async setEnquiryStatus(sellerId: string, enquiryId: string, status: EnquiryStatus) {
    const mine = eq(materialEnquiries.sellerId, sellerId);
    const named = and(eq(materialEnquiries.id, enquiryId), mine);
    const send = this.database
      .select({ userId: materialEnquiries.userId, createdAt: materialEnquiries.createdAt })
      .from(materialEnquiries)
      .where(named);
    await this.database
      .update(materialEnquiries)
      .set({ status })
      .where(and(mine, sql`(${materialEnquiries.userId}, ${materialEnquiries.createdAt}) in ${send}`));

    const [row] = await this.database
      .select(SELLER_ENQUIRY)
      .from(materialEnquiries)
      .innerJoin(users, eq(users.id, materialEnquiries.userId))
      .where(named)
      .limit(1);
    return row ?? null;
  }

  async listForUser(userId: string, limit = 50) {
    const rows = await this.database
      .select(SELECT_ORDER)
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.placedAt))
      .limit(limit);

    return this.withItems(rows);
  }

  /**
   * Scoped to the owner deliberately.
   *
   * An order code is guessable enough that looking one up by code alone would
   * hand a stranger someone's name, phone number and site address.
   */
  async findForUser(orderCode: string, userId: string) {
    const [order] = await this.database
      .select(SELECT_ORDER)
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(and(eq(orders.orderCode, orderCode), eq(orders.userId, userId)))
      .limit(1);

    if (!order) return null;
    const [withItems] = await this.withItems([order]);
    return withItems ?? null;
  }

  /** The order this customer already placed from this checkout attempt, if any. */
  async findByIdempotencyKey(userId: string, idempotencyKey: string) {
    const [order] = await this.database
      .select(SELECT_ORDER)
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(and(eq(orders.userId, userId), eq(orders.idempotencyKey, idempotencyKey)))
      .limit(1);

    if (!order) return null;
    const [withItems] = await this.withItems([order]);
    return withItems ?? null;
  }

  /**
   * One query for every line, and one for every refund, rather than one per
   * order. Only refunds Cashfree completed count: a pending one can still be
   * refused, and the buyer is told about a refund only once it succeeds.
   */
  private async withItems<T extends { id: string }>(rows: T[]) {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);

    const [items, refunded] = await Promise.all([
      this.database.select(SELECT_ITEM).from(orderItems).where(inArray(orderItems.orderId, ids)),
      this.refundedPaise(ids),
    ]);

    return rows.map((row) => ({
      ...row,
      items: items.filter((item) => item.orderId === row.id),
      refundedPaise: refunded.get(row.id) ?? 0,
    }));
  }

  /** What went back to the buyer on each of these orders, in one query. */
  private async refundedPaise(orderIds: string[]): Promise<Map<string, number>> {
    const sums = await this.database
      .select({ orderId: refunds.orderId, paise: sql<string>`sum(${refunds.amountPaise})` })
      .from(refunds)
      .where(and(inArray(refunds.orderId, orderIds), eq(refunds.status, 'succeeded')))
      .groupBy(refunds.orderId);
    return new Map(sums.map((sum) => [sum.orderId, Number(sum.paise)]));
  }
}

/**
 * Who to tell about an order — the buyer, and the seller's own account —
 * read with whichever connection or transaction the caller holds, so it sees
 * the change it is being asked about.
 *
 * Shared by the payment and delivery paths rather than written twice.
 */
export async function orderAudience(executor: Executor, orderId: string): Promise<OrderAudience> {
  const [row] = await executor
    .select({
      orderCode: orders.orderCode,
      buyerUserId: orders.userId,
      sellerUserId: sellers.userId,
      totalPaise: orders.totalPaise,
      itemCount: sql<number>`(select count(*)::int from orders.order_items i where i.order_id = ${orders.id})`,
    })
    .from(orders)
    .leftJoin(sellers, eq(sellers.id, orders.sellerId))
    .where(eq(orders.id, orderId));

  if (row === undefined) throw new Error(`orderAudience: no order ${orderId}`);

  return {
    orderCode: row.orderCode,
    buyerUserId: row.buyerUserId,
    sellerUserId: row.sellerUserId ?? null,
    totalPaise: Number(row.totalPaise),
    itemCount: Number(row.itemCount),
  };
}
