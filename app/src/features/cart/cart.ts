import type { Sku } from '@buybuild/contracts/types';

/**
 * What is in the cart, and nothing else.
 *
 * A line is a SKU and a quantity. No price, no name, no unit — those are read
 * from the catalogue when something is drawn, so a repriced product cannot sit
 * in somebody's cart at yesterday's number. It is also what the order request
 * carries: the server prices from its own catalogue, so a customer cannot name
 * their own price.
 */
export interface CartLine {
  /**
   * The offer, not the product.
   *
   * Several sellers may stock the same bag of cement at different prices, so
   * the product alone cannot say whose terms are in the basket — and it is the
   * offer the order names.
   */
  offerId: string;
  quantity: number;
}

/**
 * The server refuses an order below a SKU's minimum, so the cart must not be
 * able to hold one. Adding starts at the minimum rather than at one — a
 * quantity the customer would only be told off for later is not a quantity.
 */
export function addToCart(lines: readonly CartLine[], sku: Sku): CartLine[] {
  const existing = lines.find((line) => line.offerId === sku.offerId);

  return existing
    ? lines.map((line) =>
        line.offerId === sku.offerId ? { ...line, quantity: line.quantity + 1 } : line,
      )
    : [...lines, { offerId: sku.offerId, quantity: Math.max(1, sku.minOrderQty) }];
}

/**
 * Below the minimum there is no valid quantity, so the line goes rather than
 * sticking at a number the customer cannot change and cannot order.
 */
export function setQuantity(
  lines: readonly CartLine[],
  offerId: string,
  quantity: number,
  minOrderQty: number,
): CartLine[] {
  if (quantity < Math.max(1, minOrderQty)) return removeFromCart(lines, offerId);

  return lines.map((line) => (line.offerId === offerId ? { ...line, quantity } : line));
}

export function removeFromCart(lines: readonly CartLine[], offerId: string): CartLine[] {
  return lines.filter((line) => line.offerId !== offerId);
}

export interface PricedLine {
  sku: Sku;
  quantity: number;
  subtotalPaise: number;
  gstPaise: number;
}

export interface CartTotals {
  lines: PricedLine[];
  subtotalPaise: number;
  gstPaise: number;
  /** Before delivery, which needs a pincode and is quoted by the server. */
  totalPaise: number;
}

/** 1800 basis points is 18%. The server's own unit — see orders.service.ts. */
const BASIS_POINTS = 10_000;

/**
 * What the cart comes to, before delivery.
 *
 * Rounded per line and not on the basket, because the rate differs per line —
 * cement is taxed at 28% and steel at 18%, so one rate across the basket would
 * be wrong for both. This deliberately mirrors the server's arithmetic so the
 * cart and the order agree; the server remains the authority, and checkout
 * shows its number rather than this one.
 *
 * A line whose offer has gone — withdrawn, or from a seller who no longer
 * serves this pincode — is dropped rather than priced at zero. An item silently
 * worth nothing is how a basket quietly undercharges.
 */
export function priceCart(lines: readonly CartLine[], skus: readonly Sku[]): CartTotals {
  const priced: PricedLine[] = [];

  for (const line of lines) {
    const sku = skus.find((row) => row.offerId === line.offerId);
    if (!sku) continue;

    const subtotalPaise = sku.pricePaise * line.quantity;

    priced.push({
      sku,
      quantity: line.quantity,
      subtotalPaise,
      gstPaise: Math.round((subtotalPaise * sku.gstRateBp) / BASIS_POINTS),
    });
  }

  const subtotalPaise = priced.reduce((sum, line) => sum + line.subtotalPaise, 0);
  const gstPaise = priced.reduce((sum, line) => sum + line.gstPaise, 0);

  return { lines: priced, subtotalPaise, gstPaise, totalPaise: subtotalPaise + gstPaise };
}
