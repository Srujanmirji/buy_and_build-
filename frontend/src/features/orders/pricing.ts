import type { Sku } from '@buybuild/contracts/types';
import type { CartItem } from '../materials/types';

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
}

export interface PricedCart {
  deliveryPaise: number;
  gstPaise: number;
  lines: PricedLine[];
  subtotalPaise: number;
  totalPaise: number;
  /** Things the customer must be told before paying. */
  warnings: string[];
}

export function priceCart(items: CartItem[], catalogue: Sku[]): PricedCart {
  const byCode = new Map(catalogue.map((sku) => [sku.skuCode, sku]));
  const lines: PricedLine[] = [];
  const warnings: string[] = [];

  for (const item of items) {
    const sku = byCode.get(item.sku.id);

    /**
     * No offer means nobody is selling it here — it is a catalogue entry with
     * an enquiry button, not a purchase. It cannot normally reach a basket,
     * because a basket names an offer; this catches the stale case where a
     * saved basket outlives the offer it was built from.
     */
    if (!sku) {
      warnings.push(`${item.sku.name} is no longer available and has been left out.`);
      continue;
    }

    if (sku.offerId === null) {
      warnings.push(`${sku.name} has no seller in your area yet. Ask us for a quote instead.`);
      continue;
    }

    if (!sku.inStock || sku.pricePaise === null) {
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
    });

    if (sku.pricePaise !== item.sku.pricePaise) {
      warnings.push(`${sku.name} is now priced differently. The updated price is shown below.`);
    }
  }

  const subtotalPaise = lines.reduce((sum, line) => sum + line.subtotalPaise, 0);
  const gstPaise = lines.reduce((sum, line) => sum + line.gstPaise, 0);
  const deliveryPaise =
    subtotalPaise === 0 || subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE ? 0 : FLAT_DELIVERY_PAISE;

  return {
    lines,
    subtotalPaise,
    gstPaise,
    deliveryPaise,
    totalPaise: subtotalPaise + gstPaise + deliveryPaise,
    warnings,
  };
}
