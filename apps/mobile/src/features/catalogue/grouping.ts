import type { Sku } from '@buybuild/contracts/types';

/**
 * One product, and everyone selling it.
 *
 * The catalogue comes back one row per offer, so a bag of cement two sellers
 * stock arrives as two rows sharing one product id. Shown raw, that is the
 * same card twice under the same list key — and the product page took
 * whichever row the API happened to return first, so a buyer could be handed
 * the dearer seller without ever seeing the cheaper one.
 *
 * ponytail: a port of frontend/src/features/materials/grouping.ts, not a
 * shared import — the only package both apps depend on is the generated
 * contracts, and a new workspace package for thirty lines costs more than it
 * saves. The rules are pinned by tests on both sides. Extract it when a third
 * copy appears or the rules change.
 */
export interface GroupedProduct {
  /** The product's own id, shared by every offer on it. */
  id: string;
  /** The row to describe the product with — name, brand, image, unit. */
  product: Sku;
  /** Cheapest first; a row with no price (an enquiry) last. */
  offers: Sku[];
  /** The cheapest real price, or null when nobody sells it here. */
  fromPricePaise: number | null;
  /** Offers that can actually be bought, our own price included. */
  offerCount: number;
  /** Sellers among those offers. Our own price has no seller. */
  sellerCount: number;
  /** Nobody sells it, or everybody who does is out of stock. */
  isUnavailable: boolean;
}

/** Folds offer rows into products. Products keep the order they arrived in. */
export function groupByProduct(rows: readonly Sku[]): GroupedProduct[] {
  const byProduct = new Map<string, Sku[]>();

  for (const row of rows) {
    byProduct.set(row.id, [...(byProduct.get(row.id) ?? []), row]);
  }

  return [...byProduct.values()].map((group) => {
    // Cheapest first, no price last — an enquiry is not a free product.
    const offers = [...group].sort((a, b) => {
      if (a.pricePaise === null || b.pricePaise === null) {
        return (a.pricePaise === null ? 1 : 0) - (b.pricePaise === null ? 1 : 0);
      }
      return a.pricePaise - b.pricePaise;
    });
    const priced = offers.filter((offer) => offer.pricePaise !== null && offer.offerId !== null);
    const product = offers[0] as Sku;

    return {
      id: product.id,
      product,
      offers,
      fromPricePaise: priced[0]?.pricePaise ?? null,
      offerCount: priced.length,
      sellerCount: priced.filter((offer) => offer.sellerId).length,
      isUnavailable: priced.length === 0 || priced.every((offer) => !offer.inStock),
    };
  });
}
