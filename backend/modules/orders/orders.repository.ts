import { and, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { skus } from '../catalogue/catalogue.schema.js';
import { orderItems, orders } from './orders.schema.js';

export interface NewOrderLine {
  gstRateBp: number;
  lineGstPaise: number;
  lineSubtotalPaise: number;
  name: string;
  quantity: number;
  skuCode: string;
  skuId: string;
  unit: string;
  unitPricePaise: number;
}

export interface NewOrder {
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

const SELECT_ORDER = {
  id: orders.id,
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
  subtotalPaise: orders.subtotalPaise,
  gstPaise: orders.gstPaise,
  deliveryPaise: orders.deliveryPaise,
  totalPaise: orders.totalPaise,
  placedAt: orders.placedAt,
};

const SELECT_ITEM = {
  orderId: orderItems.orderId,
  skuId: orderItems.skuId,
  skuCode: orderItems.skuCode,
  name: orderItems.name,
  unit: orderItems.unit,
  unitPricePaise: orderItems.unitPricePaise,
  gstRateBp: orderItems.gstRateBp,
  quantity: orderItems.quantity,
  lineSubtotalPaise: orderItems.lineSubtotalPaise,
  lineGstPaise: orderItems.lineGstPaise,
};

export class OrdersRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** Active SKUs, for the public catalogue. */
  async listActiveSkus() {
    return this.database
      .select()
      .from(skus)
      .where(eq(skus.isActive, true))
      .orderBy(skus.category, skus.skuCode);
  }

  /**
   * The rows an order will be priced from.
   *
   * Only active SKUs are returned, so a delisted id simply goes missing and the
   * service refuses the order rather than billing for something withdrawn.
   */
  async findSkusForPricing(ids: string[]) {
    if (ids.length === 0) return [];
    return this.database
      .select()
      .from(skus)
      .where(and(inArray(skus.id, ids), eq(skus.isActive, true)));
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
          subtotalPaise: BigInt(input.subtotalPaise),
          gstPaise: BigInt(input.gstPaise),
          deliveryPaise: BigInt(input.deliveryPaise),
          totalPaise: BigInt(input.totalPaise),
        })
        .returning(SELECT_ORDER);

      if (!order) throw new Error('Order insert returned no row');

      const items = await tx
        .insert(orderItems)
        .values(
          input.items.map((item) => ({
            orderId: order.id,
            skuId: item.skuId,
            skuCode: item.skuCode,
            name: item.name,
            unit: item.unit,
            unitPricePaise: BigInt(item.unitPricePaise),
            gstRateBp: item.gstRateBp,
            quantity: item.quantity,
            lineSubtotalPaise: BigInt(item.lineSubtotalPaise),
            lineGstPaise: BigInt(item.lineGstPaise),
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
      .returning(SELECT_ORDER);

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
  async markPaid(razorpayOrderId: string, razorpayPaymentId: string) {
    const [row] = await this.database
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
      .returning(SELECT_ORDER);

    return row ?? null;
  }

  async findByIdForUser(orderId: string, userId: string) {
    const [row] = await this.database
      .select(SELECT_ORDER)
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    return row ?? null;
  }

  async listForUser(userId: string, limit = 50) {
    const rows = await this.database
      .select(SELECT_ORDER)
      .from(orders)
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
