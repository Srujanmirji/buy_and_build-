import { zOrder } from '@buybuild/contracts/schemas';
import type { Order, PlaceOrderRequest } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/**
 * Places an order. Ids and quantities only.
 *
 * No amount crosses the wire, so a customer cannot name their own price: the
 * server prices every line from its own catalogue, applies GST per line, and
 * quotes delivery from the pincode. What comes back is what will be charged.
 */
export function placeOrder(request: PlaceOrderRequest, idempotencyKey: string): Promise<Order> {
  return apiRequest('/v1/orders', parsedWith(zOrder), {
    method: 'POST',
    body: request,
    // Names this attempt: sent again after a dropped connection, it gets the
    // order already placed back instead of creating a second one.
    headers: { 'Idempotency-Key': idempotencyKey },
    fallbackError: 'Could not place your order.',
  });
}

/**
 * Every order this account has placed. Only ever its own — the server takes
 * the account from the session, not from anything sent here.
 */
export function listMyOrders(): Promise<Order[]> {
  return apiRequest(
    '/v1/orders',
    (json) => {
      if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');
      return json.map((row) => parsedWith(zOrder)(row));
    },
    { fallbackError: 'Could not load your orders.' },
  );
}

export function getOrder(orderCode: string): Promise<Order> {
  return apiRequest(`/v1/orders/${orderCode}`, parsedWith(zOrder), {
    fallbackError: 'Could not load that order.',
  });
}

/**
 * Cancels an order nobody has paid for. The server ends any payment window
 * open at Cashfree first, and refuses (409, with its reason) if a payment is
 * still going through or the order turns out to be paid.
 */
export function cancelOrder(orderCode: string): Promise<Order> {
  return apiRequest(`/v1/orders/${encodeURIComponent(orderCode)}/cancel`, parsedWith(zOrder), {
    method: 'POST',
    fallbackError: 'Could not cancel the order.',
  });
}

/**
 * The server's word for "we do not deliver there".
 *
 * Worth naming rather than matching on a sentence: the copy can change, the
 * code cannot without the contract changing with it.
 */
export const PINCODE_NOT_SERVICEABLE = 'PINCODE_NOT_SERVICEABLE';
