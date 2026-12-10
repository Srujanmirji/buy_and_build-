import type { Sku } from '@buybuild/contracts/types';
import type { CartItem } from '../../shared/types/materials';

/**
 * Reconciles the cart against the server's catalogue.
 *
 * The cart stores whole SKU objects, prices included, captured whenever the
 * item was added — possibly days ago from a fixture. The server bills from its
 * own catalogue and ignores anything the browser sends. Left alone those two
 * numbers drift, and the customer sees ₹380 on the summary and is charged ₹400.
 *
 * So checkout prices the cart the same way the server will, and says plainly
 * when something changed rather than letting it surface on the invoice.
 */

const BASIS_POINTS = 10_000;

/** Matches the server. Both are placeholders until the client confirms them. */
export const FREE_DELIVERY_THRESHOLD_PAISE = 199_900;
export const FLAT_DELIVERY_PAISE = 25_000;

export interface PricedLine {
  gstPaise: number;
  name: string;
  /** The catalogue code, which is also the cart's own id for this item. */
  skuCode: string;
  quantity: number;
  skuId: string;
  /**
   * The offer, which is what an order names.
   *
   * A product no longer has one price: several sellers may stock the same bag
   * of cement, so naming the product alone would leave the server guessing
   * whose price was agreed to.
   */
  offerId: string;
  subtotalPaise: number;
  unit: string;
  unitPricePaise: number;
  /** Set when the cart's price is stale; the server's price is what is charged. */
  wasPricePaise?: number;
  /**
   * Who ships this line. The server places one order per seller, so this is
   * what decides which order a line lands in. The platform's own stock has no
   * seller and is its own group.
   */
  sellerKey: string;
  sellerName: string;
}

/** One seller's share of a basket: it becomes one order, with its own delivery. */
export interface SellerGroup {
  sellerKey: string;
  sellerName: string;
  lines: PricedLine[];
  subtotalPaise: number;
  gstPaise: number;
  deliveryPaise: number;
  totalPaise: number;
}

export const PLATFORM_SELLER_KEY = 'platform';
export const PLATFORM_SELLER_NAME = 'Buy N Build';

/**
 * Splits priced lines by seller, keeping the order sellers first appear in.
 *
 * Free delivery is judged per seller: each is a separate truck from a separate
 * depot, so ₹1,000 from one seller and ₹1,000 from another is not a ₹2,000
 * delivery.
 */
export function groupBySeller(lines: PricedLine[]): SellerGroup[] {
  const groups = new Map<string, PricedLine[]>();
  for (const line of lines) {
    groups.set(line.sellerKey, [...(groups.get(line.sellerKey) ?? []), line]);
  }

  return [...groups.entries()].map(([sellerKey, groupLines]) => {
    const subtotalPaise = groupLines.reduce((sum, line) => sum + line.subtotalPaise, 0);
    const gstPaise = groupLines.reduce((sum, line) => sum + line.gstPaise, 0);
    const deliveryPaise =
      subtotalPaise === 0 || subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE
        ? 0
        : FLAT_DELIVERY_PAISE;

    return {
      sellerKey,
      sellerName: groupLines[0]?.sellerName ?? PLATFORM_SELLER_NAME,
      lines: groupLines,
      subtotalPaise,
      gstPaise,
      deliveryPaise,
      totalPaise: subtotalPaise + gstPaise + deliveryPaise,
    };
  });
}

/** One seller's share of the cart as the buyer first sees it, before checkout re-prices it. */
export interface CartSellerGroup {
  sellerKey: string;
  sellerName: string;
  items: CartItem[];
  subtotalPaise: number;
  deliveryPaise: number;
}

/**
 * Groups the cart's own lines by seller, for the cart drawer.
 *
 * Uses what the cart saved, so it is a preview: checkout prices the same split
 * from the server's catalogue. A basket saved before lines carried a seller id
 * falls back to the seller's name, then to the platform's own stock.
 */
export function groupCartBySeller(items: CartItem[]): CartSellerGroup[] {
  const groups = new Map<string, CartItem[]>();
  for (const item of items) {
    const key = item.sku.sellerId ?? item.sku.sellerName ?? PLATFORM_SELLER_KEY;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return [...groups.entries()].map(([sellerKey, groupItems]) => {
    const subtotalPaise = groupItems.reduce(
      (sum, item) => sum + item.sku.pricePaise * item.quantity,
      0,
    );
    return {
      sellerKey,
      sellerName: groupItems[0]?.sku.sellerName ?? PLATFORM_SELLER_NAME,
      items: groupItems,
      subtotalPaise,
      deliveryPaise:
        subtotalPaise === 0 || subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE
          ? 0
          : FLAT_DELIVERY_PAISE,
    };
  });
}

export interface PricedCart {
  /** One entry per seller; each is placed as its own order. */
  groups: SellerGroup[];
  deliveryPaise: number;
  gstPaise: number;
  lines: PricedLine[];
  subtotalPaise: number;
  totalPaise: number;
  /** Things the customer must be told before paying. */
  warnings: string[];
}

export function priceCart(items: CartItem[], catalogue: Sku[]): PricedCart {
  /**
   * Keyed by offer, not by product.
   *
   * Keying by `skuCode` kept only the last offer per product, so a basket
   * holding Dharwad's cement at ₹385 was priced against whichever seller the
   * catalogue happened to return last — the wrong price, and an order placed
   * with the wrong seller's `offerId`. Invisible while every product had one
   * seller, and a mischarge the moment one had two.
   *
   * A basket saved before this change has no `offerId` and simply does not
   * match, which the "no longer available" warning below already covers. That
   * is the right way to fail: a dropped line the customer is told about beats a
   * line billed to somebody who never agreed to sell it.
   */
  const byOffer = new Map(
    catalogue.filter((sku) => sku.offerId !== null).map((sku) => [sku.offerId, sku]),
  );
  const lines: PricedLine[] = [];
  const warnings: string[] = [];

  for (const item of items) {
    const sku = item.sku.offerId === null ? undefined : byOffer.get(item.sku.offerId);

    /**
     * No offer means nobody is selling it here — it is a catalogue entry with
     * an enquiry button, not a purchase. It cannot normally reach a basket,
     * because a basket names an offer; this catches the stale case where a
     * saved basket outlives the offer it was built from.
     */
    /**
     * The offer this line named has gone: withdrawn, out of the buyer's area,
     * or from a seller since suspended. Also the case for a basket saved before
     * lines named an offer at all.
     *
     * There is no enquiry case here. A basket is keyed by offer and a product
     * with no seller has none, so one can never be in it.
     */
    if (!sku) {
      warnings.push(`${item.sku.name} is no longer available and has been left out.`);
      continue;
    }

    if (!sku.inStock || sku.pricePaise === null || sku.offerId === null) {
      warnings.push(`${sku.name} is no longer available and has been left out.`);
      continue;
    }

    if (sku.minOrderQty !== null && item.quantity < sku.minOrderQty) {
      warnings.push(`${sku.name} has a minimum order of ${sku.minOrderQty} ${sku.unit}.`);
    }

    const subtotalPaise = sku.pricePaise * item.quantity;
    lines.push({
      skuId: sku.id,
      offerId: sku.offerId,
      skuCode: sku.skuCode,
      name: sku.name,
      unit: sku.unit,
      quantity: item.quantity,
      unitPricePaise: sku.pricePaise,
      subtotalPaise,
      // Rounded per line because the rate varies per line — cement is taxed at
      // 28% and steel at 18%, so one rate over the basket is wrong for both.
      gstPaise: Math.round((subtotalPaise * sku.gstRateBp) / BASIS_POINTS),
      ...(sku.pricePaise === item.sku.pricePaise ? {} : { wasPricePaise: item.sku.pricePaise }),
      sellerKey: sku.sellerId ?? PLATFORM_SELLER_KEY,
      sellerName: sku.sellerName ?? PLATFORM_SELLER_NAME,
    });

    if (sku.pricePaise !== item.sku.pricePaise) {
      warnings.push(`${sku.name} is now priced differently. The updated price is shown below.`);
    }
  }

  const subtotalPaise = lines.reduce((sum, line) => sum + line.subtotalPaise, 0);
  const gstPaise = lines.reduce((sum, line) => sum + line.gstPaise, 0);
  // Summed per seller, not judged on the whole basket: see groupBySeller.
  const groups = groupBySeller(lines);
  const deliveryPaise = groups.reduce((sum, group) => sum + group.deliveryPaise, 0);

  return {
    groups,
    lines,
    subtotalPaise,
    gstPaise,
    deliveryPaise,
    totalPaise: subtotalPaise + gstPaise + deliveryPaise,
    warnings,
  };
}
