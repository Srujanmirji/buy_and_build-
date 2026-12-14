import type { PlaceOrderRequest } from '@buybuild/contracts/types';

/**
 * Placing a basket that holds several sellers: one order each, one after
 * another, as the website does. Plain functions, so a failure halfway is
 * tested without a network.
 */

/** One seller's order, ready to send: only that seller's items, with the shared delivery details. */
export interface SellerRequest {
  /** Which seller: its idempotency key is kept per seller for the whole checkout. */
  sellerKey: string;
  sellerName: string;
  request: PlaceOrderRequest;
}

export interface PlacedOrder {
  orderCode: string;
  sellerName: string;
}

/**
 * Places each seller's order in turn and stops at the first that fails.
 *
 * `onPlaced` runs as soon as the server has each order, so that seller's
 * items leave the cart then and not before: after a failure, what is still
 * in the cart is exactly what was not ordered, and pressing Place order again
 * sends only that.
 */
export async function placeEachSeller(
  sellers: readonly SellerRequest[],
  place: (seller: SellerRequest) => Promise<{ orderCode: string }>,
  onPlaced: (seller: SellerRequest, order: PlacedOrder) => void,
): Promise<{ placed: PlacedOrder[]; failed: { seller: SellerRequest; error: unknown } | null }> {
  const placed: PlacedOrder[] = [];
  for (const seller of sellers) {
    try {
      const order = await place(seller);
      const done = { orderCode: order.orderCode, sellerName: seller.sellerName };
      placed.push(done);
      onPlaced(seller, done);
    } catch (error) {
      return { placed, failed: { seller, error } };
    }
  }
  return { placed, failed: null };
}

/**
 * What to say when an order could not be placed. With some already placed it
 * names them, so nobody orders those twice thinking nothing went through.
 */
export function placeFailureMessage(input: {
  placed: readonly PlacedOrder[];
  totalOrders: number;
  failedSeller: string;
  reason: string;
}): string {
  if (input.placed.length === 0) return input.reason;
  const codes = input.placed.map((order) => order.orderCode).join(', ');
  return `${input.placed.length} of ${input.totalOrders} orders placed (${codes}). The order from ${input.failedSeller} couldn’t be placed: ${input.reason} Those items are still in your cart.`;
}
