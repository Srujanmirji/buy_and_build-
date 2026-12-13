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
  // No offer, nobody selling it here — an enquiry, not a purchase. A cart line
  // names an offer, so there is nothing to put in one.
  const offerId = sku.offerId;
  if (offerId === null) return [...lines];

  const existing = lines.find((line) => line.offerId === offerId);

  return existing
    ? lines.map((line) =>
        line.offerId === offerId ? { ...line, quantity: line.quantity + 1 } : line,
      )
    : [...lines, { offerId, quantity: Math.max(1, sku.minOrderQty ?? 1) }];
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

/**
 * A product with a seller behind it.
 *
 * Most of the catalogue has no offer and no price — those are enquiries, and
 * they never reach a basket. Saying so in the type means every screen that
 * renders a cart line can show a price without checking for one.
 */
export type SellableSku = Sku & { offerId: string; pricePaise: number };

export interface PricedLine {
  sku: SellableSku;
  quantity: number;
  subtotalPaise: number;
  gstPaise: number;
}

/**
 * One seller's part of the basket, which becomes one order: the server takes
 * one seller per order, because each seller prices their own delivery.
 */
export interface SellerGroup {
  /** The seller's id, or `platform` for the platform's own stock. */
  sellerKey: string;
  sellerName: string;
  lines: PricedLine[];
  subtotalPaise: number;
  gstPaise: number;
  /** Before delivery. */
  totalPaise: number;
}

export interface CartTotals {
  lines: PricedLine[];
  /** By seller, in the order each seller was first added, as the website groups them. */
  groups: SellerGroup[];
  subtotalPaise: number;
  gstPaise: number;
  /** Before delivery, which needs a pincode and is quoted by the server. */
  totalPaise: number;
}

/** The platform's own stock has no seller: the website's words for it, here too. */
export const PLATFORM_SELLER_KEY = 'platform';
export const PLATFORM_SELLER_NAME = 'Buy N Build';

/** Who sells it, as the buyer reads it. The catalogue may leave a platform offer's seller out entirely. */
export function sellerLabel(sellerName: string | null | undefined): string {
  return sellerName ?? PLATFORM_SELLER_NAME;
}

function groupBySeller(lines: readonly PricedLine[]): SellerGroup[] {
  const groups = new Map<string, SellerGroup>();
  for (const line of lines) {
    const sellerKey = line.sku.sellerId ?? PLATFORM_SELLER_KEY;
    const group = groups.get(sellerKey) ?? {
      sellerKey,
      sellerName: sellerLabel(line.sku.sellerName),
      lines: [],
      subtotalPaise: 0,
      gstPaise: 0,
      totalPaise: 0,
    };
    groups.set(sellerKey, {
      ...group,
      lines: [...group.lines, line],
      subtotalPaise: group.subtotalPaise + line.subtotalPaise,
      gstPaise: group.gstPaise + line.gstPaise,
      totalPaise: group.totalPaise + line.subtotalPaise + line.gstPaise,
    });
  }
  return [...groups.values()];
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

    // Priced lines come from offers, so a null price here means the offer went
    // away under a basket somebody had already filled.
    if (sku.pricePaise === null || sku.offerId === null) continue;

    const subtotalPaise = sku.pricePaise * line.quantity;

    priced.push({
      sku: sku as SellableSku,
      quantity: line.quantity,
      subtotalPaise,
      gstPaise: Math.round((subtotalPaise * sku.gstRateBp) / BASIS_POINTS),
    });
  }

  const subtotalPaise = priced.reduce((sum, line) => sum + line.subtotalPaise, 0);
  const gstPaise = priced.reduce((sum, line) => sum + line.gstPaise, 0);

  return {
    lines: priced,
    groups: groupBySeller(priced),
    subtotalPaise,
    gstPaise,
    totalPaise: subtotalPaise + gstPaise,
  };
}
