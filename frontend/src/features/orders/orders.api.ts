import { problemMessage } from '../../lib/problem';
import { zOrder, zPaymentIntent, zSku } from '@buybuild/contracts/schemas';
import type {
  ConfirmPaymentRequest,
  Order,
  PaymentIntent,
  PlaceOrderRequest,
  Sku,
} from '@buybuild/contracts/types';

/**
 * Materials catalogue and orders, from the server.
 *
 * Nothing here sends a price. The server prices every order from its own
 * catalogue, so the only honest thing the browser can do is ask what things
 * cost and show that.
 */
async function request<T>(
  path: string,
  init: RequestInit,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(problemMessage(json, fallback));
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

/**
 * Validates an array element by element.
 *
 * Hand-rolled for the same reason as the listings client: zod is not a frontend
 * dependency, it only arrives transitively through the contracts package, and
 * importing it directly is how a build breaks later for no visible reason.
 */
function arrayOf<T>(item: { safeParse: (value: unknown) => { success: boolean; data?: T } }) {
  return {
    safeParse(value: unknown) {
      if (!Array.isArray(value)) return { success: false as const };
      const out: T[] = [];
      for (const entry of value) {
        const parsed = item.safeParse(entry);
        if (!parsed.success || parsed.data === undefined) return { success: false as const };
        out.push(parsed.data);
      }
      return { success: true as const, data: out };
    },
  };
}

/**
 * The catalogue as it looks from one pincode.
 *
 * Sellers register the areas they deliver to, so what is on sale depends on
 * where the buyer is. Without a pincode the server sends only the platform's
 * own stock — which is honest, and less than the buyer could actually order.
 */
export function fetchCatalogue(pincode?: string): Promise<Sku[]> {
  const query = pincode ? `?pincode=${encodeURIComponent(pincode)}` : '';

  return request(
    `/v1/catalogue/skus${query}`,
    {},
    arrayOf(zSku),
    'Could not load the materials catalogue.',
  );
}

export function placeOrder(order: PlaceOrderRequest): Promise<Order> {
  return request(
    '/v1/orders',
    {
      body: JSON.stringify(order),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zOrder,
    'Could not place your order.',
  );
}

export function fetchMyOrders(): Promise<Order[]> {
  return request('/v1/orders', {}, arrayOf(zOrder), 'Could not load your orders.');
}

/**
 * Opens a payment for an order that has already been placed.
 *
 * Throws when payments are not switched on — merchant KYC is still in
 * progress — so checkout can fall back to collecting on delivery rather than
 * showing a broken pay button.
 */
export function startOrderPayment(orderCode: string): Promise<PaymentIntent> {
  return request(
    `/v1/orders/${encodeURIComponent(orderCode)}/payment`,
    { method: 'POST' },
    zPaymentIntent,
    'Could not start the payment.',
  );
}

/**
 * Hands Razorpay's answer to the server, which verifies the signature before
 * believing any of it. Nothing here decides that a payment happened.
 */
export function confirmOrderPayment(input: ConfirmPaymentRequest): Promise<Order> {
  return request(
    '/v1/orders/payment/confirm',
    {
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zOrder,
    'Could not confirm the payment.',
  );
}
