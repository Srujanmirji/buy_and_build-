import type {
  ConfirmPaymentRequest,
  Order,
  PaymentIntent,
  PlaceOrderRequest,
  Sku,
} from '@buybuild/contracts/types';

import {
  ConflictError,
  NotFoundError,
  PaymentRequiredError,
} from '../../src/http/app-error.js';
import {
  createRazorpayOrder,
  isTestKey,
  isValidPaymentSignature,
  readRazorpayConfig,
} from '../payments/razorpay.js';
import type { DeliveryRateRow, GeoRepository } from '../geo/geo.repository.js';
import type { NewOrderLine, OrdersRepository } from './orders.repository.js';

type DeliveryRate = DeliveryRateRow;

type Repository = Pick<
  OrdersRepository,
  | 'attachRazorpayOrder'
  | 'create'
  | 'findForUser'
  | 'findSkusForPricing'
  | 'listActiveSkus'
  | 'listForUser'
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
function quoteDelivery(rate: DeliveryRate | null, subtotalPaise: number): number {
  const freeAbovePaise =
    rate?.freeAbovePaise === undefined || rate.freeAbovePaise === null
      ? FREE_DELIVERY_THRESHOLD_PAISE
      : Number(rate.freeAbovePaise);
  const baseFeePaise =
    rate === null ? FLAT_DELIVERY_PAISE : Number(rate.baseFeePaise);

  return subtotalPaise >= freeAbovePaise ? 0 : baseFeePaise;
}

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
    // Both null and absent mean the same thing here — not paid — so this reads
    // falsy rather than comparing against null and tripping over undefined.
    paymentStatus: row.paymentStatus ?? 'unpaid',
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    placedAt: row.placedAt.toISOString(),
  };
}

export class OrdersService {
  constructor(
    private readonly repository: Repository,
    /** Optional so existing tests construct the service unchanged. */
    private readonly geo?: Pick<GeoRepository, 'findDeliveryRate'>,
  ) {}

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
    const deliveryPincode = input.deliveryPincode.trim();
    const rate = (await this.geo?.findDeliveryRate(deliveryPincode)) ?? null;

    if (rate !== null && !rate.isServiceable) {
      throw new ConflictError(
        'PINCODE_NOT_SERVICEABLE',
        `We do not deliver to ${deliveryPincode} yet. Try another address.`,
      );
    }

    const deliveryPaise = quoteDelivery(rate, subtotalPaise);

    return toOrder(
      await this.repository.create({
        userId,
        items,
        deliveryName: input.deliveryName.trim(),
        deliveryPhone: input.deliveryPhone.trim(),
        deliveryPincode,
        deliveryAddress: input.deliveryAddress.trim(),
        deliverySlot: input.deliverySlot.trim(),
        subtotalPaise,
        gstPaise,
        deliveryPaise,
        totalPaise: subtotalPaise + gstPaise + deliveryPaise,
      }),
    );
  }

  /**
   * Opens a payment for an order the customer already placed.
   *
   * The amount is read from the stored order. Taking it from the request would
   * let a customer pay one rupee for a lakh of cement — the same rule that
   * keeps checkout honest, applied at the till.
   */
  async startPayment(orderCode: string, userId: string): Promise<PaymentIntent> {
    const config = readRazorpayConfig();
    if (!config) {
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

    const razorpayOrder = await createRazorpayOrder(config, {
      amountPaise: Number(order.totalPaise),
      receipt: order.orderCode,
    });

    await this.repository.attachRazorpayOrder(order.id, userId, razorpayOrder.id);

    return {
      amountPaise: Number(order.totalPaise),
      isTestMode: isTestKey(config),
      orderCode: order.orderCode,
      razorpayKeyId: config.keyId,
      razorpayOrderId: razorpayOrder.id,
    };
  }

  /**
   * Believes a payment only once Razorpay's signature checks out.
   *
   * The browser reports success and the browser is not a source of truth about
   * money. Without this check, marking an order paid is a POST anybody can
   * write by hand.
   */
  async confirmPayment(input: ConfirmPaymentRequest, userId: string): Promise<Order> {
    const config = readRazorpayConfig();
    if (!config) {
      throw new ConflictError('PAYMENT_NOT_CONFIGURED', 'Online payment is not switched on yet.');
    }

    const isValid = isValidPaymentSignature(config, {
      orderId: input.razorpayOrderId,
      paymentId: input.razorpayPaymentId,
      signature: input.razorpaySignature,
    });

    if (!isValid) {
      throw new PaymentRequiredError(
        'PAYMENT_NOT_VERIFIED',
        'We could not verify that payment. Nothing has been charged to your order.',
      );
    }

    const paid = await this.repository.markPaid(input.razorpayOrderId, input.razorpayPaymentId);

    // Nothing moved from pending to paid: either this callback already landed,
    // or the Razorpay order belongs to somebody else's order. Reading it back
    // tells the two apart without inventing a state.
    if (!paid) {
      const existing = await this.repository.findForUser(input.razorpayOrderId, userId);
      throw new ConflictError(
        'PAYMENT_NOT_APPLIED',
        existing?.paymentStatus === 'paid'
          ? 'This payment has already been recorded'
          : 'That payment does not match an order awaiting payment',
      );
    }

    const withItems = await this.repository.findForUser(paid.orderCode, userId);
    return toOrder(withItems ?? { ...paid, items: [] });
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
