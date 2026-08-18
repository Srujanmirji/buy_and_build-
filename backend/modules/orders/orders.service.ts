import type { Order, PlaceOrderRequest, Sku } from '@buybuild/contracts/types';

import { ConflictError, NotFoundError } from '../../src/http/app-error.js';
import type { NewOrderLine, OrdersRepository } from './orders.repository.js';

type Repository = Pick<
  OrdersRepository,
  'create' | 'findForUser' | 'findSkusForPricing' | 'listActiveSkus' | 'listForUser'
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

const BASIS_POINTS = 10_000;

function toSku(row: SkuRow): Sku {
  return {
    id: row.id,
    skuCode: row.skuCode,
    name: row.name,
    category: row.category,
    brand: row.brand,
    specification: row.specification,
    pricePaise: Number(row.pricePaise),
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

function toOrder(row: OrderRow): Order {
  return {
    id: row.id,
    orderCode: row.orderCode,
    status: row.status,
    items: row.items.map((item) => ({
      skuId: item.skuId,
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
    placedAt: row.placedAt.toISOString(),
  };
}

export class OrdersService {
  constructor(private readonly repository: Repository) {}

  async catalogue(): Promise<Sku[]> {
    return (await this.repository.listActiveSkus()).map(toSku);
  }

  /**
   * Prices and records an order.
   *
   * The request carries SKU ids and quantities and nothing else — no amounts
   * cross the wire in that direction. Every figure below comes from the
   * catalogue row the server just read, which is the whole point: a client that
   * could send prices could name its own.
   */
  async place(input: PlaceOrderRequest, userId: string): Promise<Order> {
    // Two lines naming the same SKU would each price correctly and together
    // slip past a per-line minimum-quantity check, so fold them first.
    const wanted = new Map<string, number>();
    for (const line of input.items) {
      wanted.set(line.skuId, (wanted.get(line.skuId) ?? 0) + line.quantity);
    }

    const rows = await this.repository.findSkusForPricing([...wanted.keys()]);
    const bySkuId = new Map(rows.map((row) => [row.id, row]));

    const items: NewOrderLine[] = [];
    for (const [skuId, quantity] of wanted) {
      const sku = bySkuId.get(skuId);

      // Missing means unknown or delisted — both are refusals rather than a
      // silently dropped line, because a customer who ordered five things and
      // is billed for four has not been told.
      if (!sku) {
        throw new ConflictError('SKU_UNAVAILABLE', 'One of these items is no longer available');
      }
      if (!sku.inStock) {
        throw new ConflictError('SKU_OUT_OF_STOCK', `${sku.name} is out of stock`);
      }
      if (quantity < sku.minOrderQty) {
        throw new ConflictError(
          'BELOW_MINIMUM_QUANTITY',
          `${sku.name} has a minimum order of ${sku.minOrderQty} ${sku.unit}`,
        );
      }

      const unitPricePaise = Number(sku.pricePaise);
      const lineSubtotalPaise = unitPricePaise * quantity;

      items.push({
        skuId: sku.id,
        skuCode: sku.skuCode,
        name: sku.name,
        unit: sku.unit,
        unitPricePaise,
        gstRateBp: sku.gstRateBp,
        quantity,
        lineSubtotalPaise,
        // Rounded per line, because the rate differs per line — cement is taxed
        // at 28% and steel at 18%, so a single rate applied to the basket would
        // be wrong for both.
        lineGstPaise: Math.round((lineSubtotalPaise * sku.gstRateBp) / BASIS_POINTS),
      });
    }

    const subtotalPaise = items.reduce((sum, item) => sum + item.lineSubtotalPaise, 0);
    const gstPaise = items.reduce((sum, item) => sum + item.lineGstPaise, 0);
    const deliveryPaise =
      subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE ? 0 : FLAT_DELIVERY_PAISE;

    return toOrder(
      await this.repository.create({
        userId,
        items,
        deliveryName: input.deliveryName.trim(),
        deliveryPhone: input.deliveryPhone.trim(),
        deliveryPincode: input.deliveryPincode.trim(),
        deliveryAddress: input.deliveryAddress.trim(),
        deliverySlot: input.deliverySlot.trim(),
        subtotalPaise,
        gstPaise,
        deliveryPaise,
        totalPaise: subtotalPaise + gstPaise + deliveryPaise,
      }),
    );
  }

  async listMine(userId: string): Promise<Order[]> {
    return (await this.repository.listForUser(userId)).map(toOrder);
  }

  async findMine(orderCode: string, userId: string): Promise<Order> {
    const row = await this.repository.findForUser(orderCode, userId);
    if (!row) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order');
    return toOrder(row);
  }
}
