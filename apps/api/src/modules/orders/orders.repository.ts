import { and, desc, eq, exists, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { brands, categories, offers, skus } from '../catalogue/catalogue.schema.js';
import { sellerPincodes, sellers } from '../identity/identity.schema.js';
import { ledgerEntries } from '../payouts/payouts.schema.js';
import type { Executor } from '../notifications/notifications.repository.js';
import type { OrderAudience } from '../notifications/order-messages.js';
import { orderItems, orders } from './orders.schema.js';

export interface SkuPage {
  limit: number;
  offset: number;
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
}

const RETURN_ORDER = {
  id: orders.id,
  deliveryCode: orders.deliveryCode,
  deliveredAt: orders.deliveredAt,
  paymentStatus: orders.paymentStatus,
  razorpayOrderId: orders.razorpayOrderId,
  razorpayPaymentId: orders.razorpayPaymentId,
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

export class OrdersRepository {
  constructor(private readonly database: NodePgDatabase) {}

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
   * An offer with no seller is the platform's own stock and reaches everywhere.
   * A seller's offer reaches only the pincodes he registered, and only while he
   * is active — a suspended seller disappears from every shelf at once, which
   * is the point of suspending him.
   *
   * With no pincode, only the platform's own stock is priced. Everything else
   * is an enquiry, because with no location there is no way to say which
   * sellers can reach the buyer, and quoting one of their prices would be
   * advertising cement that cannot be delivered.
   */
  async listActiveSkus(pincode: string | null, page: SkuPage | null = null) {
    /**
     * Whether this offer can actually be bought from here.
     *
     * The seller check is an `exists` rather than a join so that it can sit in
     * the offer's own `ON` clause. That placement is the whole trick: a
     * condition in the `WHERE` would drop the row, taking the product with it,
     * and a product nobody delivers to would vanish instead of becoming an
     * enquiry — which is the behaviour being replaced.
     *
     * A seller with no commission rate is excluded on purpose. The order
     * service refuses rather than inventing a rate, so pricing his goods would
     * put a number on a card that checkout then rejects. Found by seeding a
     * real seller and being told `SELLER_NOT_READY` after adding his cement to
     * a basket.
     */
    const buyableHere = pincode === null
      ? isNull(offers.sellerId)
      : or(
          isNull(offers.sellerId),
          exists(
            this.database
              .select({ one: sql`1` })
              .from(sellers)
              .innerJoin(sellerPincodes, eq(sellerPincodes.sellerId, sellers.id))
              .where(
                and(
                  eq(sellers.id, offers.sellerId),
                  eq(sellers.status, 'active'),
                  isNotNull(sellers.commissionBp),
                  eq(sellerPincodes.pincode, pincode),
                ),
              ),
          ),
        );

    return this.database
      .select(SKU_WITH_OFFER)
      .from(skus)
      .leftJoin(offers, and(eq(offers.skuId, skus.id), eq(offers.isActive, true), buyableHere))
      .innerJoin(categories, eq(categories.slug, skus.category))
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .leftJoin(sellers, eq(sellers.id, offers.sellerId))
      .where(and(eq(skus.isActive, true), page === null ? undefined : this.skuIdsOn(page)))
      .orderBy(skus.category, skus.skuCode);
  }

  /**
   * The products on one page, chosen before the offers are joined.
   *
   * A product has a row per seller pricing it, so a `LIMIT` on the joined
   * rows would cut a product's offers in half at the page edge. Paging the
   * products and joining afterwards keeps every offer with its product.
   */
  private skuIdsOn(page: SkuPage) {
    return inArray(
      skus.id,
      this.database
        .select({ id: skus.id })
        .from(skus)
        .where(eq(skus.isActive, true))
        .orderBy(skus.category, skus.skuCode)
        .limit(page.limit)
        .offset(page.offset),
    );
  }

  /** Products on sale, for the total a paged client counts pages from. */
  async countActiveSkus() {
    return this.database.$count(skus, eq(skus.isActive, true));
  }

  /**
   * The rows an order will be priced from, addressed by offer.
   *
   * Only live offers on live products from sellers who are not suspended, so a
   * withdrawn id simply goes missing and the service refuses the order rather
   * than billing for something nobody is selling any more.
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
      .where(
        and(
          inArray(offers.id, offerIds),
          eq(skus.isActive, true),
          eq(offers.isActive, true),
          // Platform stock has no seller to be suspended.
          or(isNull(offers.sellerId), eq(sellers.status, 'active')),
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
      .where(and(eq(sellers.id, sellerId), eq(sellers.status, 'active')));

    return row ?? null;
  }

  /**
   * Writes the order and its lines together.
   *
   * In one transaction because a half-written order is worse than none: an
   * order row with no lines is a charge with nothing to deliver, and lines with
   * no order are unreachable. The database also checks the arithmetic on both
   * tables as they are written.
   */
  async create(input: NewOrder) {
    return this.database.transaction(async (tx) => {
      const [order] = await tx
        .insert(orders)
        .values({
          orderCode: `BNB-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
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
        })
        .returning(RETURN_ORDER);

      if (!order) throw new Error('Order insert returned no row');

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

  /** Records the Razorpay order this one will be collected against. */
  async attachRazorpayOrder(orderId: string, userId: string, razorpayOrderId: string) {
    const [row] = await this.database
      .update(orders)
      .set({ razorpayOrderId, paymentStatus: 'pending', updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .returning(RETURN_ORDER);

    return row ?? null;
  }

  /**
   * Marks an order paid.
   *
   * Scoped to the order that actually opened this Razorpay order, and refuses
   * one already settled. Razorpay can deliver the same success more than once —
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
    razorpayOrderId: string,
    razorpayPaymentId: string,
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
          razorpayPaymentId,
          paidAt: new Date(),
          status: 'confirmed',
          updatedAt: new Date(),
        })
        .where(
          and(eq(orders.razorpayOrderId, razorpayOrderId), eq(orders.paymentStatus, 'pending')),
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

  async findByIdForUser(orderId: string, userId: string) {
    const [row] = await this.database
      .select(SELECT_ORDER)
      .from(orders)
      .leftJoin(sellers, eq(sellers.id, orders.sellerId))
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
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

  /** One query for every line, rather than one per order. */
  private async withItems<T extends { id: string }>(rows: T[]) {
    if (rows.length === 0) return [];

    const items = await this.database
      .select(SELECT_ITEM)
      .from(orderItems)
      .where(
        inArray(
          orderItems.orderId,
          rows.map((row) => row.id),
        ),
      );

    return rows.map((row) => ({
      ...row,
      items: items.filter((item) => item.orderId === row.id),
    }));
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
