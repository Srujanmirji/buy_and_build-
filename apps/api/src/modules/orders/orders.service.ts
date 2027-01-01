import { randomBytes } from 'node:crypto';

import type { Logger } from 'pino';

import type { NotificationsService } from '../notifications/notifications.service.js';
import type { UnappliedPaymentsService } from './unapplied-payments.service.js';
import { orderCancelled, orderConfirmed, orderReceived } from '../notifications/order-messages.js';
import type {
  CatalogueFacets,
  CatalogueSitemap,
  ConfirmPaymentRequest,
  Order,
  OrderQuote,
  OrderQuoteRequest,
  PaymentIntent,
  PlaceOrderRequest,
  SellerOrderPage,
  Sku,
} from '@buybuild/contracts/types';

import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  PaymentRequiredError,
} from '../../platform/http/app-error.js';
import {
  CashfreeError,
  createCashfreeOrder,
  findSuccessfulPayment,
  lookUpPayments,
  getCashfreeOrder,
  readCashfreeConfig,
  terminateCashfreeOrder,
  type CashfreeConfig,
  type ReconcileFailure,
} from '../payments/cashfree.js';
import type { DeliveryRateRow, GeoRepository } from '../geo/geo.repository.js';
import type {
  NewOrderLine,
  OrdersRepository,
  OrderStatus,
  SkuPage,
  SkuQuery,
  SkuSort,
} from './orders.repository.js';
import { orderingClosed } from './ordering.service.js';
import { sellerPartOfRefund } from './refund-split.js';
import { priceRange, withGst } from './price-range.js';

/** Left this long, a payment's webhook should have arrived; ask Cashfree instead. */
const RECONCILE_AFTER_MS = 15 * 60 * 1000;
/** Older than this, a pending payment was abandoned, not lost. */
const RECONCILE_WITHIN_MS = 3 * 24 * 60 * 60 * 1000;
const RECONCILE_BATCH = 50;

/** How long a payment window stays open. An abandoned one closes itself after this. */
const PAYMENT_WINDOW_MS = 30 * 60 * 1000;
/**
 * Unpaid this long, an order is cancelled by the daily expiry.
 *
 * ponytail: 3 days is decision C8's default until the client confirms it.
 */
const UNPAID_ORDER_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
/** One day's expiry. Oldest first, so a backlog drains over the following days. */
const EXPIRY_BATCH = 500;

/** What ending a Cashfree order found: over, paid after all, or still taking a payment. */
type GatewayOutcome = 'ended' | 'paid' | 'busy';

type DeliveryRate = DeliveryRateRow;

type Repository = Pick<
  OrdersRepository,
  | 'attachGatewayOrder'
  | 'cancelUnpaid'
  | 'create'
  | 'findByGatewayOrder'
  | 'findByIdempotencyKey'
  | 'findForUser'
  | 'findOffersForPricing'
  | 'findSellerTerms'
  | 'countActiveSkus'
  | 'countActiveCards'
  | 'catalogueFacets'
  | 'findGroupSummaries'
  | 'listActiveSkus'
  | 'listAwaitingPayment'
  | 'listForSeller'
  | 'listRecentlyCancelled'
  | 'listSitemapSkus'
  | 'listForUser'
  | 'listStaleUnpaid'
  | 'markPaid'
>;

type SkuRow = Awaited<ReturnType<OrdersRepository['listActiveSkus']>>[number];
type OrderRow = Awaited<ReturnType<OrdersRepository['listForUser']>>[number];

/**
 * Free delivery above ₹1,999, ₹250 below it.
 *
 * The same numbers the materials catalogue promises on its progress bar. They
 * live here as well as in the browser because the browser's copy is a preview —
 * this one is what gets charged. Both are placeholders until the client
 * confirms them, and delivery will eventually vary by pincode.
 */
export const FREE_DELIVERY_THRESHOLD_PAISE = 199_900;
export const FLAT_DELIVERY_PAISE = 25_000;

/**
 * What delivery costs to one pincode.
 *
 * Before this, every pincode in India was ₹250 and every pincode in India was
 * serviceable, so an order to Srinagar from a Hubballi warehouse was accepted
 * at the same price as one across town. An admin can now set a real fee, or
 * mark a pincode as one we do not deliver to at all.
 *
 * No row means the flat default, deliberately: the rates table shipped empty,
 * and treating "no rate set" as "we do not deliver" would have closed the whole
 * country.
 */
interface SellerTerms {
  deliveryFeePaise: bigint | null;
  freeAbovePaise: bigint | null;
}

/**
 * The seller's own terms come first, where there is a seller.
 *
 * Two sellers serving one pincode may charge differently to reach the same
 * street, which is the whole reason a platform-wide table cannot be the only
 * answer any more. The platform's own stock has always used that table, and a
 * seller who has set no terms at all falls back to it.
 *
 * A seller's terms are taken as a set, not merged field by field. Mixing them
 * would apply the platform's free-above threshold to a seller's own fee — his
 * ₹150 delivery quietly becoming free above ₹2,000 because of a number he
 * never agreed to, which is the platform giving away somebody else's money.
 * So a seller who names a fee and no threshold means "always this fee".
 *
 * Free delivery is zero and no terms is null. Different answers, so every
 * check is on null rather than on falsiness — a seller who delivers free must
 * not be read as having said nothing and billed the platform's ₹250.
 */
function quoteDelivery(
  rate: DeliveryRate | null,
  subtotalPaise: number,
  seller: SellerTerms | null = null,
): number {
  if (seller?.deliveryFeePaise != null) {
    const freeAbovePaise =
      seller.freeAbovePaise === null ? Infinity : Number(seller.freeAbovePaise);

    return subtotalPaise >= freeAbovePaise ? 0 : Number(seller.deliveryFeePaise);
  }

  const freeAbovePaise =
    rate?.freeAbovePaise == null ? FREE_DELIVERY_THRESHOLD_PAISE : Number(rate.freeAbovePaise);
  const baseFeePaise = rate === null ? FLAT_DELIVERY_PAISE : Number(rate.baseFeePaise);

  return subtotalPaise >= freeAbovePaise ? 0 : baseFeePaise;
}

const BASIS_POINTS = 10_000;

function toSku(row: SkuRow): Sku {
  return {
    id: row.id,
    // What an order names. The product alone cannot say whose price was agreed
    // to once more than one seller stocks it.
    offerId: row.offerId,
    sellerId: row.sellerId,
    sellerName: row.sellerName ?? null,
    skuCode: row.skuCode,
    name: row.name,
    category: row.category,
    // Sent with the product so a client renders what it is given, rather than
    // keeping its own map of slugs to names that goes stale the moment the
    // admin adds a category.
    categoryName: row.categoryName,
    brand: row.brand,
    brandName: row.brandName,
    specification: row.specification,
    specs: row.specs,
    description: row.description,
    features: row.features,
    images: row.images,
    hsnCode: row.hsnCode,
    subcategory: row.subcategory,
    subcategoryName: row.subcategoryName,
    productType: row.productType,
    productTypeName: row.productTypeName,
    // `Number(null)` is 0, and a card reading "₹0" is worse than one saying
    // nobody sells it here — it is a price, and a customer would expect to be
    // charged it. Null has to survive the bigint conversion.
    pricePaise: row.pricePaise === null ? null : Number(row.pricePaise),
    mrpPaise: row.mrpPaise === null ? null : Number(row.mrpPaise),
    unit: row.unit,
    gstRateBp: row.gstRateBp,
    inStock: row.inStock,
    minOrderQty: row.minOrderQty,
    imageUrl: row.imageUrl,
    badge: row.badge,
    deliveryTime: row.deliveryTime,
    isQrVerified: row.isQrVerified,
    ratingCount: row.ratingCount,
    // Null until somebody has rated it. Sending 0 renders as zero stars, which
    // reads as "rated badly" rather than "not rated yet".
    averageRating:
      row.ratingCount > 0 ? Math.round((row.ratingSum / row.ratingCount) * 10) / 10 : null,
  };
}

/**
 * `sellerName` is optional because an insert cannot join.
 *
 * A write path knows the seller from what it just priced and passes the name
 * in; a read path joins for it. Neither has to remember which it is.
 */
/** The unique index that keeps one order per checkout attempt (orders.schema.ts). */
const ONE_ORDER_PER_ATTEMPT = 'orders_one_order_per_attempt_idx';

/**
 * Whether an insert lost a race to another request with the same idempotency
 * key. Drizzle wraps the driver's error; the Postgres code is on the cause.
 */
function isSameKeyRace(error: unknown): boolean {
  for (let cause: unknown = error; cause instanceof Error; cause = cause.cause) {
    const { code, constraint } = cause as { code?: string; constraint?: string };
    if (code === '23505' && constraint === ONE_ORDER_PER_ATTEMPT) return true;
  }
  return false;
}

function toOrder(
  row: Omit<OrderRow, 'refundedPaise'> & { sellerName?: string | null; refundedPaise?: number },
): Order {
  return {
    id: row.id,
    orderCode: row.orderCode,
    status: row.status,
    // Who sold it. Null is the platform's own stock, not a missing answer.
    sellerName: row.sellerName ?? null,
    // The customer reads this out to the driver on arrival. It exists only
    // once the goods are on their way, and this order is already scoped to
    // its owner.
    deliveryCode: row.deliveryCode ?? null,
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    items: row.items.map((item) => ({
      skuId: item.skuId,
      offerId: item.offerId,
      skuCode: item.skuCode,
      name: item.name,
      unit: item.unit,
      unitPricePaise: Number(item.unitPricePaise),
      gstRateBp: item.gstRateBp,
      quantity: item.quantity,
      lineSubtotalPaise: Number(item.lineSubtotalPaise),
      lineGstPaise: Number(item.lineGstPaise),
    })),
    deliveryName: row.deliveryName,
    deliveryPhone: row.deliveryPhone,
    deliveryPincode: row.deliveryPincode,
    deliveryAddress: row.deliveryAddress,
    deliverySlot: row.deliverySlot,
    subtotalPaise: Number(row.subtotalPaise),
    gstPaise: Number(row.gstPaise),
    deliveryPaise: Number(row.deliveryPaise),
    totalPaise: Number(row.totalPaise),
    // Both null and absent mean the same thing here — not paid — so this reads
    // falsy rather than comparing against null and tripping over undefined.
    paymentStatus: row.paymentStatus ?? 'unpaid',
    // Absent only on an order built by hand just now (placed, or just paid),
    // which can't have been refunded yet.
    refundedPaise: row.refundedPaise ?? 0,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    placedAt: row.placedAt.toISOString(),
  };
}

export const MAX_SKU_PAGE_SIZE = 100;

/** What one sitemap file may hold. The website trims further to fit its other pages. */
const SITEMAP_PRODUCT_LIMIT = 50_000;

/**
 * `limit` and `offset` from a query string, or no page at all.
 *
 * No `limit` is no page here; `toSkuQuery` decides what that means.
 * A `limit` that is not a whole number is refused rather than ignored, because
 * a client that thinks it is paging and is not will hold six hundred rows
 * without knowing.
 */
function toSkuPage(limit: unknown, offset: unknown): SkuPage | null {
  if (limit === undefined) {
    if (offset !== undefined) {
      throw new BadRequestError('INVALID_PAGE', 'An offset needs a limit.');
    }
    return null;
  }

  const size = wholeNumber(limit);
  const skip = offset === undefined ? 0 : wholeNumber(offset);
  if (size === null || size < 1 || skip === null) {
    throw new BadRequestError(
      'INVALID_PAGE',
      'limit must be a whole number from 1, and offset a whole number from 0.',
    );
  }

  return { limit: Math.min(size, MAX_SKU_PAGE_SIZE), offset: skip };
}

function wholeNumber(value: unknown): number | null {
  return typeof value === 'string' && /^\d{1,9}$/.test(value) ? Number(value) : null;
}

const SORTS: readonly SkuSort[] = ['relevance', 'price_asc', 'price_desc'];
const SLUG = /^[a-z0-9_]{1,40}$/;
/** Brands may be longer than categories: `brands_slug_check`. */
const BRAND_SLUG = /^[a-z0-9_]{1,60}$/;
const SKU_CODE = /^[A-Za-z0-9_-]{1,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A product page, or a basket: more than this is not either. */
const MAX_LISTED = 50;

/**
 * A comma-separated list where every entry must look like `shape`. Absent is
 * undefined; anything malformed is refused, so a typo in a link is a visible
 * error rather than a page that silently ignores the filter.
 */
function listOf(value: unknown, shape: RegExp, name: string): string[] | undefined {
  if (value === undefined) return undefined;
  const entries = typeof value === 'string' ? value.split(',').map((entry) => entry.trim()) : [];
  if (entries.length === 0 || entries.length > MAX_LISTED || !entries.every((entry) => shape.test(entry))) {
    throw new BadRequestError('INVALID_FILTER', `${name} is not a valid list.`);
  }
  return entries;
}

/** The query string of a catalogue read, checked. Nothing in it is trusted. */
function toSkuQuery(query: Record<string, unknown>): SkuQuery {
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const category = query.category;
  if (category !== undefined && (typeof category !== 'string' || !SLUG.test(category))) {
    throw new BadRequestError('INVALID_FILTER', 'category is not a category.');
  }
  const sort = query.sort;
  if (sort !== undefined && !SORTS.includes(sort as SkuSort)) {
    throw new BadRequestError('INVALID_FILTER', `sort is one of ${SORTS.join(', ')}.`);
  }
  // Anyone can ask, and the whole catalogue is 60,000 rows, so no `limit` is
  // the first page. Not for products asked for by name: MAX_LISTED bounds those,
  // and cutting them short would drop lines from a basket without a word.
  const isNamed = query.code !== undefined || query.offerIds !== undefined;
  const page =
    toSkuPage(query.limit, query.offset) ?? (isNamed ? null : { limit: MAX_SKU_PAGE_SIZE, offset: 0 });
  const minPricePaise = toPricePaise(query.minPrice, 'minPrice');
  const maxPricePaise = toPricePaise(query.maxPrice, 'maxPrice');

  return {
    ...(q === '' ? {} : { q }),
    ...(category === undefined ? {} : { category: category as string }),
    ...(query.subcategory === undefined ? {} : { subcategories: listOf(query.subcategory, SLUG, 'subcategory') }),
    ...(query.brand === undefined ? {} : { brands: listOf(query.brand, BRAND_SLUG, 'brand') }),
    ...(query.seller === undefined ? {} : { sellers: listOf(query.seller, UUID, 'seller') }),
    ...(query.inStock === 'true' ? { inStock: true } : {}),
    ...(sort === undefined ? {} : { sort: sort as SkuSort }),
    ...(query.code === undefined ? {} : { codes: listOf(query.code, SKU_CODE, 'code') }),
    ...(query.offerIds === undefined ? {} : { offerIds: listOf(query.offerIds, UUID, 'offerIds') }),
    ...(page === null ? {} : { page }),
    ...(minPricePaise === undefined ? {} : { minPricePaise }),
    ...(maxPricePaise === undefined ? {} : { maxPricePaise }),
  };
}

/** A price bound in paise with GST: a whole number, none at all when left out. */
function toPricePaise(value: unknown, name: string): number | undefined {
  if (value === undefined || value === '') return undefined;
  const paise = typeof value === 'string' && /^\d{1,12}$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isSafeInteger(paise)) {
    throw new BadRequestError('INVALID_FILTER', `${name} is a price in paise, a whole number.`);
  }
  return paise;
}

/** A six-digit pincode, or none; anything else is refused rather than ignored. */
function toPincode(value: unknown): string | null {
  const wanted = typeof value === 'string' ? value.trim() : '';
  if (wanted !== '' && !/^[1-9][0-9]{5}$/.test(wanted)) {
    throw new BadRequestError('INVALID_PINCODE', 'A pincode is six digits.');
  }
  return wanted === '' ? null : wanted;
}

export class OrdersService {
  constructor(
    private readonly repository: Repository,
    /** Optional so existing tests construct the service unchanged. */
    private readonly geo?: Pick<GeoRepository, 'findDeliveryRate'>,
    /** Optional for the same reason. Absent, payment simply notifies nobody. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    /** Optional for the same reason. Absent, money for a cancelled order is not reported. */
    private readonly logger?: Pick<Logger, 'error'>,
    /**
     * Optional for the same reason. Absent, money no order can take is only
     * logged, as before; present, it is held for staff to refund.
     */
    private readonly unapplied?: Pick<UnappliedPaymentsService, 'hold'>,
  ) {}

  /**
   * The catalogue as it looks from one pincode.
   *
   * A malformed pincode is refused rather than quietly treated as no pincode:
   * silently falling back would show a Dharwad buyer the platform's stock and
   * none of the sellers who can actually reach them, and nothing on the page
   * would say why.
   */
  /**
   * The categories and brands to filter by, each with its count of cards,
   * under the same filters as the shelf (catalogueFacets in the repository).
   */
  async catalogueFacets(query: Record<string, unknown> = {}): Promise<CatalogueFacets> {
    const pincode = toPincode(query.pincode);
    const { page: _page, sort: _sort, ...filters } = toSkuQuery(query);
    return this.repository.catalogueFacets(pincode, filters, { allBrands: query.allBrands === 'true' });
  }

  /** What the website's sitemap lists of the catalogue: every product page. */
  async sitemap(): Promise<CatalogueSitemap> {
    const rows = await this.repository.listSitemapSkus(SITEMAP_PRODUCT_LIMIT);
    return {
      products: rows.map((row) => ({ skuCode: row.skuCode, updatedAt: row.updatedAt.toISOString() })),
    };
  }

  async catalogue(
    query: Record<string, unknown> = {},
  ): Promise<{ items: Sku[]; total: number; cardTotal: number }> {
    const pincode = toPincode(query.pincode);
    const filters = toSkuQuery(query);
    // The total counts products matching the filters, never the page: it is
    // what "Showing 24 of 613" reads.
    const { page: _page, ...matching } = filters;
    // Cards too: a product with options is one card on the listing, so
    // "Showing 3 of 3" has to count those, while paging still counts products.
    const [rows, total, cardTotal] = await Promise.all([
      this.repository.listActiveSkus(pincode, filters),
      this.repository.countActiveSkus(pincode, matching),
      this.repository.countActiveCards(pincode, matching),
    ]);

    // One range per product, with GST, from every offer on it that reaches
    // here: the page holds all of a product's offers, so no second query is
    // needed for that. A product with options also gets its group's name,
    // option count and range across every option: one batched read for the
    // page, since its other options may not be on it.
    const groupIds = [...new Set(rows.map((row) => row.groupId).filter((id): id is string => id !== null))];
    const summaries = await this.repository.findGroupSummaries(groupIds, pincode);
    const groupPrices = new Map<string, number[]>();
    for (const price of summaries.prices) {
      if (price.groupId === null) continue;
      const list = groupPrices.get(price.groupId) ?? [];
      list.push(withGst(Number(price.pricePaise), price.gstRateBp));
      groupPrices.set(price.groupId, list);
    }
    const groups = new Map(
      summaries.groups.map((group) => [
        group.id,
        {
          id: group.id,
          name: group.name,
          optionCount: Number(group.optionCount),
          priceRange: priceRange(groupPrices.get(group.id) ?? []),
        },
      ]),
    );

    const pricesByProduct = new Map<string, number[]>();
    for (const row of rows) {
      if (row.offerId === null || row.pricePaise === null) continue;
      const prices = pricesByProduct.get(row.id) ?? [];
      prices.push(withGst(Number(row.pricePaise), row.gstRateBp));
      pricesByProduct.set(row.id, prices);
    }

    return {
      items: rows.map((row) => ({
        ...toSku(row),
        priceRange: priceRange(pricesByProduct.get(row.id) ?? []),
        group: (row.groupId === null ? undefined : groups.get(row.groupId)) ?? null,
      })),
      total,
      cardTotal,
    };
  }

  /**
   * Prices and records an order.
   *
   * The request carries offer ids and quantities and nothing else — no amounts
   * cross the wire in that direction. Every figure below comes from the row the
   * server just read, which is the whole point: a client that could send prices
   * could name its own.
   *
   * It names offers rather than products because a product no longer has one
   * price. Two sellers stocking the same bag of cement is the ordinary case,
   * and a server that picked between them would bill one seller's price for
   * another's goods.
   */
  async place(input: PlaceOrderRequest, userId: string, idempotencyKey?: string): Promise<Order> {
    // A retry of a checkout that already went through gets that order back.
    // Two sent at the same moment both miss this lookup; the unique index
    // refuses the second insert, which is answered with the first order below.
    if (idempotencyKey) {
      const existing = await this.findPlaced(userId, idempotencyKey);
      if (existing) return existing;
    }

    const priced = await this.price(input.items, input.deliveryPincode);

    try {
      return await this.create(input, userId, idempotencyKey, priced);
    } catch (error) {
      if (!idempotencyKey || !isSameKeyRace(error)) throw error;
      const existing = await this.findPlaced(userId, idempotencyKey);
      if (!existing) throw error;
      return existing;
    }
  }

  /** The order this buyer already placed under this key, or null. */
  async findPlaced(userId: string, idempotencyKey: string): Promise<Order | null> {
    const existing = await this.repository.findByIdempotencyKey(userId, idempotencyKey);
    return existing && toOrder(existing);
  }

  private async create(
    input: PlaceOrderRequest,
    userId: string,
    idempotencyKey: string | undefined,
    priced: Awaited<ReturnType<OrdersService['price']>>,
  ): Promise<Order> {
    return toOrder({
      // The name comes from the offers just priced rather than a second query:
      // an insert cannot join, and this code already knows whose goods these
      // are — it refused the basket a moment ago if they were not all his.
      sellerName: priced.sellerName,
      ...(await this.repository.create({
        userId,
        idempotencyKey: idempotencyKey ?? null,
        sellerId: priced.sellerId,
        items: priced.items,
        deliveryName: input.deliveryName.trim(),
        deliveryPhone: input.deliveryPhone.trim(),
        deliveryPincode: priced.deliveryPincode,
        deliveryAddress: input.deliveryAddress.trim(),
        deliverySlot: input.deliverySlot.trim(),
        subtotalPaise: priced.subtotalPaise,
        gstPaise: priced.gstPaise,
        deliveryPaise: priced.deliveryPaise,
        totalPaise: priced.totalPaise,
      })),
    });
  }

  /**
   * What placing this basket now would charge, without placing it.
   *
   * The same pricing as `place()`, refusals and all, so the delivery charge a
   * buyer sees at checkout is the one they are billed. Commission stays out:
   * what the platform keeps is between it and the seller.
   */
  async quote(input: OrderQuoteRequest): Promise<OrderQuote> {
    const { sellerName, subtotalPaise, gstPaise, deliveryPaise, totalPaise } = await this.price(
      input.items,
      input.deliveryPincode,
    );

    return { sellerName, subtotalPaise, gstPaise, deliveryPaise, totalPaise };
  }

  /** Prices a basket for one delivery pincode, refusing what cannot be sold there. */
  private async price(lines: PlaceOrderRequest['items'], pincode: string) {
    // Two lines naming the same offer would each price correctly and together
    // slip past a per-line minimum-quantity check, so fold them first.
    const wanted = new Map<string, number>();
    for (const line of lines) {
      wanted.set(line.offerId, (wanted.get(line.offerId) ?? 0) + line.quantity);
    }

    const rows = await this.repository.findOffersForPricing([...wanted.keys()]);
    const byOfferId = new Map(rows.map((row) => [row.offerId, row]));

    const items: NewOrderLine[] = [];
    for (const [offerId, quantity] of wanted) {
      const offer = byOfferId.get(offerId);

      // Missing means unknown, withdrawn, or from a seller who has been
      // suspended — all refusals rather than a silently dropped line, because
      // a customer who ordered five things and is billed for four has not been
      // told.
      if (!offer) {
        throw new ConflictError('SKU_UNAVAILABLE', 'One of these items is no longer available');
      }
      if (!offer.inStock) {
        throw new ConflictError('SKU_OUT_OF_STOCK', `${offer.name} is out of stock`);
      }
      /**
       * Refused here, before any money moves.
       *
       * Stock only comes down at payment, so this window is seconds wide and
       * two customers can still both get through it. That is deliberate: a
       * payment must not fail after the money is taken, so the decrement
       * clamps at zero and somebody makes a phone call. Catching it here means
       * almost nobody ever gets that call.
       *
       * A null count is a seller who does not count, not a seller with none.
       */
      if (offer.stockQty !== null && quantity > offer.stockQty) {
        throw new ConflictError(
          'NOT_ENOUGH_STOCK',
          `${offer.name} — only ${offer.stockQty} ${offer.unit} left`,
        );
      }
      if (quantity < offer.minOrderQty) {
        throw new ConflictError(
          'BELOW_MINIMUM_QUANTITY',
          `${offer.name} has a minimum order of ${offer.minOrderQty} ${offer.unit}`,
        );
      }

      /**
       * A seller with no rate cannot sell.
       *
       * There would be no answer to what the platform kept, and inventing one
       * — nought, or some default — is how a seller finds out months later
       * that he was charged a number nobody agreed. An admin sets the rate;
       * until then the offer can exist and simply cannot be bought.
       *
       * The platform's own stock has no seller and no commission: there is no
       * cut to take on selling to yourself.
       */
      if (offer.sellerId !== null && offer.commissionBp === null) {
        throw new ConflictError(
          'SELLER_NOT_READY',
          `${offer.sellerName ?? 'This seller'} is not set up to take orders yet.`,
        );
      }

      const commissionBp = offer.sellerId === null ? 0 : (offer.commissionBp ?? 0);
      const unitPricePaise = Number(offer.pricePaise);
      const lineSubtotalPaise = unitPricePaise * quantity;

      items.push({
        skuId: offer.id,
        offerId: offer.offerId,
        sellerId: offer.sellerId,
        skuCode: offer.skuCode,
        name: offer.name,
        unit: offer.unit,
        unitPricePaise,
        gstRateBp: offer.gstRateBp,
        quantity,
        lineSubtotalPaise,
        // Rounded per line, because the rate differs per line — cement is taxed
        // at 28% and steel at 18%, so a single rate applied to the basket would
        // be wrong for both.
        lineGstPaise: Math.round((lineSubtotalPaise * offer.gstRateBp) / BASIS_POINTS),
        commissionBp,
        // On the goods, not on the GST or the delivery: the tax is the
        // government's and the delivery charge is the seller's own cost.
        commissionPaise: Math.round((lineSubtotalPaise * commissionBp) / BASIS_POINTS),
      });
    }

    /**
     * One seller per order.
     *
     * Delivery is priced per seller, so a single order carrying two sellers'
     * delivery charges is a lie the invoice cannot tell. The website and the
     * app split a basket into one order per seller before sending it; this is
     * the same rule where it cannot be edited out, because they are not the
     * only things that can post here.
     */
    const sellerIds = new Set(items.map((item) => item.sellerId));
    if (sellerIds.size > 1) {
      throw new ConflictError(
        'MIXED_SELLERS',
        'These items come from different sellers. Order from one at a time.',
      );
    }
    const sellerId = items[0]?.sellerId ?? null;

    const subtotalPaise = items.reduce((sum, item) => sum + item.lineSubtotalPaise, 0);
    const gstPaise = items.reduce((sum, item) => sum + item.lineGstPaise, 0);
    const deliveryPincode = pincode.trim();
    const rate = (await this.geo?.findDeliveryRate(deliveryPincode)) ?? null;

    if (rate !== null && !rate.isServiceable) {
      throw new ConflictError(
        'PINCODE_NOT_SERVICEABLE',
        `We do not deliver to ${deliveryPincode} yet. Try another address.`,
      );
    }

    /**
     * The seller has to reach the address, not the pincode they browsed from.
     *
     * The catalogue is filtered by a pincode the buyer gives while shopping;
     * the address they type at checkout is a separate answer and can be a
     * different city entirely. Without this, browsing from Dharwad and then
     * entering a Bangalore address places an order the seller cannot deliver
     * — and he only finds out when it lands.
     */
    const seller = sellerId === null ? null : await this.repository.findSellerTerms(sellerId, deliveryPincode);

    if (sellerId !== null) {
      if (seller === null) {
        throw new ConflictError('SELLER_UNAVAILABLE', 'That seller is no longer taking orders.');
      }
      if (!seller.servesPincode) {
        throw new ConflictError(
          'SELLER_DOES_NOT_SERVE',
          `${seller.businessName} does not deliver to ${deliveryPincode}.`,
        );
      }
    }

    const deliveryPaise = quoteDelivery(rate, subtotalPaise, seller);

    return {
      sellerId,
      sellerName: seller?.businessName ?? null,
      items,
      deliveryPincode,
      subtotalPaise,
      gstPaise,
      deliveryPaise,
      totalPaise: subtotalPaise + gstPaise + deliveryPaise,
    };
  }

  /**
   * Opens a payment for an order the customer already placed.
   *
   * The amount is read from the stored order. Taking it from the request would
   * let a customer pay one rupee for a lakh of cement — the same rule that
   * keeps checkout honest, applied at the till.
   *
   * While ordering is closed no payment opens, but an order already paid or
   * cancelled still says so: otherwise its buyer is told it is unpaid.
   */
  async startPayment(orderCode: string, userId: string, isOrderingOpen: boolean): Promise<PaymentIntent> {
    const config = readCashfreeConfig();
    if (!config) {
      if (!isOrderingOpen) throw orderingClosed();
      throw new ConflictError(
        'PAYMENT_NOT_CONFIGURED',
        'Online payment is not switched on yet. We will collect payment on delivery.',
      );
    }

    const order = await this.repository.findForUser(orderCode, userId);
    if (!order) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order');

    if (order.paymentStatus === 'paid') {
      throw new ConflictError('ALREADY_PAID', 'This order has already been paid for');
    }
    if (order.status === 'cancelled') {
      throw new ConflictError(
        'ORDER_CANCELLED',
        'This order was cancelled. Place it again to pay for it.',
      );
    }

    // A second "Pay" reuses the Cashfree order already open. Opening another
    // beside it would let the buyer pay twice for one order. Only an order
    // that can no longer take a payment — expired or terminated — is replaced.
    // The amount cannot have changed: an order's total is fixed when placed.
    if (order.paymentStatus === 'pending' && order.gatewayOrderId) {
      const open = await getCashfreeOrder(config, order.gatewayOrderId);
      if (open.status === 'PAID') {
        // Paid, and the webhook has not landed yet. Record it now rather than
        // offer the buyer a second payment.
        await this.reconcile(config, order.gatewayOrderId);
        throw new ConflictError('ALREADY_PAID', 'This order has already been paid for');
      }
      if (isOrderingOpen && open.status === 'ACTIVE' && open.paymentSessionId) {
        return this.intentFor(order, open.paymentSessionId, config.mode);
      }
    }
    if (!isOrderingOpen) throw orderingClosed();

    const opened = await createCashfreeOrder(config, {
      amountPaise: Number(order.totalPaise),
      // Letters and digits only, which a UUID is once its hyphens go.
      customerId: userId.replaceAll('-', ''),
      customerPhone: order.deliveryPhone,
      expiresAt: new Date(Date.now() + PAYMENT_WINDOW_MS),
      // Cashfree refuses an order id it has seen, so each attempt gets its own.
      orderId: `${order.orderCode}-${randomBytes(3).toString('hex')}`,
      orderNote: order.orderCode,
      // The buyer's orders on the website; the website has no page for one order.
      // The webhook or the reconciler records the payment whatever page they see.
      returnUrl: config.siteOrigin ? `${config.siteOrigin}/account/orders` : undefined,
    });
    const attached = await this.repository.attachGatewayOrder(
      order.id,
      userId,
      opened.orderId,
      order.gatewayOrderId,
    );
    if (!attached) {
      // Another "Pay" for this order got there first, or it was just paid. The
      // Cashfree order opened here is never shown to anyone, so nothing can be
      // paid against it.
      throw new ConflictError(
        'PAYMENT_IN_PROGRESS',
        'A payment for this order is already open. Please try again.',
      );
    }
    return this.intentFor(order, opened.paymentSessionId, config.mode);
  }

  private intentFor(
    order: { orderCode: string; totalPaise: bigint | number },
    paymentSessionId: string,
    mode: 'production' | 'sandbox',
  ): PaymentIntent {
    return {
      amountPaise: Number(order.totalPaise),
      isTestMode: mode === 'sandbox',
      orderCode: order.orderCode,
      paymentSessionId,
    };
  }

  /**
   * Believes a payment only once Cashfree says so.
   *
   * The browser reports that the checkout finished, and the browser is not a
   * source of truth about money. The server asks Cashfree for the order's
   * payments; without that, marking an order paid is a POST anybody can write
   * by hand.
   */
  async confirmPayment(input: ConfirmPaymentRequest, userId: string): Promise<Order> {
    const config = readCashfreeConfig();
    if (!config) {
      throw new ConflictError('PAYMENT_NOT_CONFIGURED', 'Online payment is not switched on yet.');
    }

    const order = await this.repository.findForUser(input.orderCode, userId);
    if (!order) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order');

    // Usually the webhook recorded this payment first. Then the buyer's
    // confirmation is simply true, and answering it with an error would tell
    // someone who paid that they did not.
    if (order.paymentStatus === 'paid') return toOrder(order);

    if (!order.gatewayOrderId) {
      throw new ConflictError('PAYMENT_NOT_APPLIED', 'No payment has been started for this order');
    }

    // Cashfree is asked; the browser is not believed.
    const { payment, isInProgress } = await lookUpPayments(config, order.gatewayOrderId);
    if (!payment && isInProgress) {
      // Not "unpaid": the buyer may approve it in their UPI app any moment, and
      // the webhook or reconciler records it then.
      throw new ConflictError(
        'PAYMENT_PENDING',
        'That payment is still being processed. It will show here once your bank confirms it.',
      );
    }
    if (!payment) {
      throw new PaymentRequiredError(
        'PAYMENT_NOT_VERIFIED',
        'We could not verify that payment. Nothing has been charged to your order.',
      );
    }

    const { paid, isHeld } = await this.applyPayment(order.gatewayOrderId, payment);
    if (!paid) {
      const latest = await this.repository.findForUser(input.orderCode, userId);
      // Paid is the answer the buyer needs, even when this lookup found a
      // second payment: that one is held, and the buyer told separately.
      if (latest?.paymentStatus === 'paid') return toOrder(latest);
      if (isHeld) {
        // The money is real and on its way back: telling the buyer it doesn't
        // match an order would send them looking for a payment that went wrong.
        throw new ConflictError(
          'PAYMENT_UNAPPLIED',
          latest?.status === 'cancelled'
            ? 'This payment arrived after the order was cancelled. We\'ll refund it — you don\'t need to do anything.'
            : 'This payment couldn\'t be applied to the order. We\'ll refund it — you don\'t need to do anything.',
        );
      }
      throw new ConflictError(
        'PAYMENT_NOT_APPLIED',
        'That payment does not match an order awaiting payment',
      );
    }

    const withItems = await this.repository.findForUser(paid.orderCode, userId);
    return toOrder(withItems ?? { sellerName: null, ...paid, items: [] });
  }

  /**
   * A payment Cashfree told us about directly, signature already checked.
   *
   * This, not the browser, is the record that money moved: a buyer whose
   * connection drops after paying still has a paid order. True when this call
   * marked it paid; false when it was already recorded, matches no order, or
   * is for a different amount than the order.
   */
  async recordWebhookPayment(
    gatewayOrderId: string,
    payment: { amountPaise: number; paymentId: string },
  ): Promise<boolean> {
    return (await this.recordPayment(gatewayOrderId, payment)) !== null;
  }

  /**
   * Asks Cashfree about payments we started but never heard back about.
   *
   * The last safety net under the browser and the webhook: an order left
   * pending for a while is looked up, and a successful payment is recorded.
   * Recording is idempotent, so running beside the webhook is harmless.
   *
   * Each order is asked about on its own: one Cashfree error is reported in
   * `failures` and tried again next run, instead of stopping every order
   * behind it.
   */
  async reconcilePendingPayments(
    now = new Date(),
  ): Promise<{ checked: number; failures: ReconcileFailure[]; recorded: number }> {
    const config = readCashfreeConfig();
    if (!config) return { checked: 0, failures: [], recorded: 0 };

    const pending = await this.repository.listAwaitingPayment(
      new Date(now.getTime() - RECONCILE_AFTER_MS),
      new Date(now.getTime() - RECONCILE_WITHIN_MS),
      RECONCILE_BATCH,
    );

    let recorded = 0;
    const failures: ReconcileFailure[] = [];
    for (const gatewayOrderId of pending) {
      try {
        if (await this.reconcile(config, gatewayOrderId)) recorded += 1;
      } catch (error) {
        failures.push({ error, id: gatewayOrderId });
      }
    }

    // Money paid on an order after it was cancelled is only ever reported by
    // its webhook: the list above holds orders awaiting payment, and a
    // cancelled one is not. So recently cancelled ones are asked about too,
    // and a payment found is held for a refund.
    const cancelled = this.unapplied
      ? await this.repository.listRecentlyCancelled(new Date(now.getTime() - RECONCILE_WITHIN_MS), RECONCILE_BATCH)
      : [];
    for (const gatewayOrderId of cancelled) {
      try {
        await this.reconcile(config, gatewayOrderId);
      } catch (error) {
        failures.push({ error, id: gatewayOrderId });
      }
    }
    return { checked: pending.length + cancelled.length, failures, recorded };
  }

  private async reconcile(
    config: NonNullable<ReturnType<typeof readCashfreeConfig>>,
    gatewayOrderId: string,
  ): Promise<boolean> {
    const payment = await findSuccessfulPayment(config, gatewayOrderId);
    return payment !== null && (await this.recordPayment(gatewayOrderId, payment)) !== null;
  }

  /**
   * Marks the order paid, telling the buyer and the seller inside the payment's
   * own transaction: if recording fails, nobody hears about an order that was
   * not confirmed. The repository runs the notifications after its duplicate
   * guard, so a second report of the same payment notifies nobody twice.
   */
  private async recordPayment(
    gatewayOrderId: string,
    payment: { amountPaise: number; paymentId: string },
  ) {
    return (await this.applyPayment(gatewayOrderId, payment)).paid;
  }

  /**
   * Applies a payment to its order or, when the order can't take it, holds it
   * for a refund (`isHeld`). Without the held-payments service it is only
   * logged, as before.
   */
  private async applyPayment(
    gatewayOrderId: string,
    payment: { amountPaise: number; paymentId: string },
  ) {
    const notifications = this.notifications;
    const paid = await this.repository.markPaid(
      gatewayOrderId,
      payment.paymentId,
      payment.amountPaise,
      notifications &&
        (async (tx, audience) => {
          await notifications.record(tx, orderConfirmed(audience));
          const seller = orderReceived(audience);
          if (seller) await notifications.record(tx, seller);
        }),
    );
    if (paid !== null) return { paid, isHeld: false };
    if (this.unapplied) return { paid, isHeld: await this.unapplied.hold(gatewayOrderId, payment) };
    await this.reportPaymentForCancelledOrder(gatewayOrderId, payment);
    return { paid, isHeld: false };
  }

  /**
   * Money that arrived for an order already cancelled is never recorded, and
   * never silently dropped either: it is logged with the order code, so
   * someone refunds it by hand.
   */
  private async reportPaymentForCancelledOrder(
    gatewayOrderId: string,
    payment: { amountPaise: number; paymentId: string },
  ) {
    const order = await this.repository.findByGatewayOrder(gatewayOrderId);
    if (order?.status !== 'cancelled') return;
    this.logger?.error(
      {
        amountPaise: payment.amountPaise,
        gatewayOrderId,
        gatewayPaymentId: payment.paymentId,
        orderCode: order.orderCode,
      },
      'payment received for a cancelled order: refund it by hand',
    );
  }

  /**
   * The buyer cancels an order they have not paid for.
   *
   * Cancelling twice answers with the cancelled order. A paid order, or one
   * already on its way, is refused: that is a refund, not a cancel.
   */
  async cancel(orderCode: string, userId: string): Promise<Order> {
    const order = await this.repository.findForUser(orderCode, userId);
    if (!order) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order');
    if (order.status === 'cancelled') return toOrder(order);

    try {
      await this.cancelUnpaid(order, 'buyer');
    } catch (error) {
      // A double tap, or the daily expiry, cancelled it first: that is what
      // was asked for, so it is answered as done.
      const latest = await this.repository.findForUser(orderCode, userId);
      if (latest?.status === 'cancelled') return toOrder(latest);
      throw error;
    }
    return toOrder((await this.repository.findForUser(orderCode, userId)) ?? order);
  }

  /**
   * Cancels unpaid orders older than UNPAID_ORDER_DAYS, daily.
   *
   * An order Cashfree shows as paid is recorded as paid instead, and one with
   * a payment still in progress is left for the next run. Each order is tried
   * on its own: one Cashfree error is reported in `failures`, not fatal.
   */
  async expireUnpaidOrders(
    now = new Date(),
  ): Promise<{ cancelled: number; checked: number; failures: ReconcileFailure[] }> {
    const stale = await this.repository.listStaleUnpaid(
      new Date(now.getTime() - UNPAID_ORDER_DAYS * DAY_MS),
      EXPIRY_BATCH,
    );

    let cancelled = 0;
    const failures: ReconcileFailure[] = [];
    for (const order of stale) {
      try {
        await this.cancelUnpaid({ ...order, status: 'placed' }, 'expired');
        cancelled += 1;
      } catch (error) {
        // Paid after all, or still being paid: nothing is wrong, it stays.
        if (error instanceof ConflictError) continue;
        failures.push({ error, id: order.orderCode });
      }
    }
    return { cancelled, checked: stale.length, failures };
  }

  /**
   * Cancels a placed, unpaid order, or throws a ConflictError saying why not.
   *
   * An order with a Cashfree order open is ended there first, so nothing can
   * be paid against it once it is cancelled here.
   *
   * Only the daily expiry tells the buyer: one who cancelled it themselves
   * has just been shown that it is cancelled.
   */
  private async cancelUnpaid(
    order: {
      gatewayOrderId: string | null;
      id: string;
      paymentStatus: string;
      status: string;
    },
    cause: 'buyer' | 'expired',
  ) {
    if (order.status !== 'placed' || !['unpaid', 'pending'].includes(order.paymentStatus)) {
      throw new ConflictError(
        'ORDER_NOT_CANCELLABLE',
        'This order has been paid for, so it cannot be cancelled here.',
      );
    }

    if (order.gatewayOrderId) {
      const config = readCashfreeConfig();
      if (!config) {
        throw new ConflictError(
          'PAYMENT_NOT_CONFIGURED',
          'We cannot check this order\'s payment right now. Please try again later.',
        );
      }
      const outcome = await this.endGatewayOrder(config, order.gatewayOrderId);
      if (outcome === 'paid') {
        throw new ConflictError('ALREADY_PAID', 'This order has already been paid for');
      }
      if (outcome === 'busy') {
        throw new ConflictError(
          'PAYMENT_PENDING',
          'A payment for this order is still being processed. Try again in a few minutes.',
        );
      }
    }

    const notifications = this.notifications;
    const cancelled = await this.repository.cancelUnpaid(
      order.id,
      order.gatewayOrderId,
      cause === 'expired' && notifications
        ? async (tx, audience) => {
            await notifications.record(tx, orderCancelled(audience, UNPAID_ORDER_DAYS));
          }
        : undefined,
    );
    if (!cancelled) {
      // Paid, or a new payment opened, since we looked.
      throw new ConflictError(
        'ORDER_CHANGED',
        'This order changed while we were cancelling it. Please look at it again.',
      );
    }
  }

  /**
   * Ends a Cashfree order so it can take no more money.
   *
   * Only TERMINATED or EXPIRED is over. A payment can succeed just as the
   * order ends, so even then its payments are checked: one found is
   * recorded, and one still in progress (a UPI request not yet approved)
   * waits. An order with money against it, or on its way, is never cancelled.
   */
  private async endGatewayOrder(
    config: CashfreeConfig,
    gatewayOrderId: string,
  ): Promise<GatewayOutcome> {
    let status: string;
    try {
      status = (await terminateCashfreeOrder(config, gatewayOrderId)).status;
    } catch (error) {
      // Cashfree refuses to terminate an order that is paid or already over.
      // A 5xx or a timeout says nothing, and goes up.
      if (!(error instanceof CashfreeError) || error.status >= 500) throw error;
      status = (await getCashfreeOrder(config, gatewayOrderId)).status;
    }
    if (status !== 'TERMINATED' && status !== 'EXPIRED' && status !== 'PAID') return 'busy';

    const { payment, isInProgress } = await lookUpPayments(config, gatewayOrderId);
    if (payment) {
      await this.recordPayment(gatewayOrderId, payment);
      return 'paid';
    }
    if (isInProgress) return 'busy';
    // Paid by Cashfree's account with no successful payment listed yet: wait.
    return status === 'PAID' ? 'busy' : 'ended';
  }

  async listMine(userId: string): Promise<Order[]> {
    return (await this.repository.listForUser(userId)).map(toOrder);
  }

  async findMine(orderCode: string, userId: string): Promise<Order> {
    const row = await this.repository.findForUser(orderCode, userId);
    if (!row) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order');
    return toOrder(row);
  }

  /**
   * The orders placed with one seller.
   *
   * Takes a seller id, never a user id: the caller is the seller module,
   * which has already checked that this account is an active seller. Nothing
   * here can widen the list beyond that one seller.
   *
   * The seller's share is the total less the commission, the same figure the
   * payout ledger records in `markPaid`, less the seller's part of whatever has
   * been refunded, worked out as the ledger works it: it always equals what the
   * ledger holds for the seller. The commission is what the platform keeps of
   * the money not refunded. That can be a paisa or two under the ledger's
   * commission, because a refund too small to move the seller's share writes
   * no ledger entry at all, so the ledger never records the platform giving it.
   */
  async listForSeller(sellerId: string, query: Record<string, unknown>): Promise<SellerOrderPage> {
    const filter = toSellerOrderFilter(query);
    const { rows, total, counts } = await this.repository.listForSeller(sellerId, filter);

    const byStatus = { placed: 0, confirmed: 0, dispatched: 0, delivered: 0, cancelled: 0 };
    for (const row of counts) byStatus[row.status] = row.count;

    return {
      items: rows.map((row) => {
        const commissionPaise = row.items.reduce(
          (sum, item) => sum + Number(item.commissionPaise),
          0,
        );
        const totalPaise = Number(row.totalPaise);
        const sharePaise = totalPaise - commissionPaise;
        const sellerRefundPaise = Number(
          sellerPartOfRefund(BigInt(sharePaise), BigInt(totalPaise), BigInt(row.refundedPaise)),
        );

        return {
          orderCode: row.orderCode,
          status: row.status,
          paymentStatus: row.paymentStatus,
          placedAt: row.placedAt.toISOString(),
          paidAt: row.paidAt?.toISOString() ?? null,
          dispatchedAt: row.dispatchedAt?.toISOString() ?? null,
          deliveredAt: row.deliveredAt?.toISOString() ?? null,
          deliveryPincode: row.deliveryPincode,
          deliverySlot: row.deliverySlot,
          items: row.items.map((item) => ({
            skuCode: item.skuCode,
            name: item.name,
            unit: item.unit,
            quantity: item.quantity,
            unitPricePaise: Number(item.unitPricePaise),
            lineSubtotalPaise: Number(item.lineSubtotalPaise),
            lineGstPaise: Number(item.lineGstPaise),
          })),
          subtotalPaise: Number(row.subtotalPaise),
          gstPaise: Number(row.gstPaise),
          deliveryPaise: Number(row.deliveryPaise),
          totalPaise,
          commissionPaise: commissionPaise - (row.refundedPaise - sellerRefundPaise),
          sellerSharePaise: sharePaise - sellerRefundPaise,
          refundedPaise: row.refundedPaise,
        };
      }),
      total,
      page: filter.page,
      limit: filter.limit,
      counts: byStatus,
    };
  }
}

const ORDER_STATUSES: readonly OrderStatus[] = [
  'placed',
  'confirmed',
  'dispatched',
  'delivered',
  'cancelled',
];
const SELLER_ORDER_PAGE_SIZE = 20;
const MAX_SELLER_ORDER_PAGE_SIZE = 100;

/**
 * A query string is whatever somebody typed.
 *
 * An unknown status is refused rather than read as "all": a tab that quietly
 * shows every order under the wrong heading is worse than an error. Page and
 * limit fall back, as the seller's product list does.
 */
function toSellerOrderFilter(query: Record<string, unknown>) {
  const asPositiveInt = (value: unknown, fallback: number, max: number) => {
    const n = Number.parseInt(String(value ?? ''), 10);
    return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : fallback;
  };

  const raw = query.status;
  let status: OrderStatus | null = null;
  if (raw !== undefined && raw !== '') {
    status = ORDER_STATUSES.find((value) => value === raw) ?? null;
    if (status === null) {
      throw new BadRequestError('INVALID_FILTER', `status is one of ${ORDER_STATUSES.join(', ')}.`);
    }
  }

  return {
    status,
    page: asPositiveInt(query.page, 1, 100_000),
    limit: asPositiveInt(query.limit, SELLER_ORDER_PAGE_SIZE, MAX_SELLER_ORDER_PAGE_SIZE),
  };
}
