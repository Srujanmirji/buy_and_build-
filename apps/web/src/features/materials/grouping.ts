import type { MaterialSKU } from '../../shared/types/materials';

/**
 * One product, and everyone selling it here.
 *
 * The catalogue comes back one row per offer, so a bag of cement three sellers
 * stock arrives as three rows. Shown raw that is three near-identical cards
 * down the page, and the buyer never learns that the same cement is cheaper two
 * cards down — which is the one thing a marketplace is for.
 */
export interface GroupedProduct {
  /** The product's own identity, shared by every offer on it. */
  id: string;
  name: string;
  brand: string;
  category: MaterialSKU['category'];
  specification: string;
  unit: string;
  imageUrl?: string;
  /** Cheapest first. Null price means nobody sells it here — an enquiry. */
  offers: MaterialSKU[];
  /** The cheapest offer's price, or null when there is no offer at all. */
  fromPricePaise: number | null;
  /** Priced offers, our own price included. */
  offerCount: number;
  /** How many sellers can actually deliver to this buyer. Our own price has no seller. */
  sellerCount: number;
  /** True when every offer is out of stock, or there are none. */
  isUnavailable: boolean;
}

/**
 * Folds offer rows into products, cheapest offer first.
 *
 * Order of products is preserved from the input, so whatever the server or the
 * screen sorted by still holds — this only collapses duplicates.
 */
export function groupByProduct(rows: MaterialSKU[]): GroupedProduct[] {
  const byProduct = new Map<string, MaterialSKU[]>();

  for (const row of rows) {
    const existing = byProduct.get(row.id);
    if (existing) existing.push(row);
    else byProduct.set(row.id, [row]);
  }

  return [...byProduct.values()].map((offers) => {
    // Cheapest first, and anything with no price last — an enquiry is not free.
    const sorted = [...offers].sort((a, b) => {
      if (a.pricePaise === null || b.pricePaise === null) {
        return (a.pricePaise === null ? 1 : 0) - (b.pricePaise === null ? 1 : 0);
      }
      return a.pricePaise - b.pricePaise;
    });
    const first = sorted[0] as MaterialSKU;
    const priced = sorted.filter((offer) => offer.pricePaise !== null);

    return {
      id: first.id,
      name: first.name,
      brand: first.brand,
      category: first.category,
      specification: first.specification,
      unit: first.unit,
      imageUrl: first.imageUrl,
      offers: sorted,
      fromPricePaise: priced[0]?.pricePaise ?? null,
      offerCount: priced.length,
      // An enquiry row is nobody, and a price with no sellerId is our own.
      sellerCount: priced.filter((offer) => offer.sellerId).length,
      isUnavailable: priced.length === 0 || priced.every((offer) => !offer.inStock),
    };
  });
}

/** A shelf item with how many more options its card stands for. */
export type WithOptions<T> = T & { moreOptions: number };

/**
 * One card per product with options, GoBuildMart's way: the first option on
 * the shelf stands for the rest, under the product's own name, with "+N more"
 * and the range across every option.
 *
 * Only the cards are merged. Paging still counts products, so the next page
 * starts where the server left off. An option whose group is switched off has
 * no group and keeps its own card.
 */
export function mergeOptions<
  T extends Pick<MaterialSKU, 'name' | 'priceRange' | 'group'> & { sellerCount: number },
>(items: T[]): WithOptions<T>[] {
  const cards: WithOptions<T>[] = [];
  const byGroup = new Map<string, WithOptions<T>>();
  for (const item of items) {
    const group = item.group;
    if (!group || group.optionCount < 2) {
      cards.push({ ...item, moreOptions: 0 });
      continue;
    }
    const card = byGroup.get(group.id);
    if (card) {
      // The most sellers any one option has here: the card cannot add them up,
      // because the same seller usually sells several sizes.
      card.sellerCount = Math.max(card.sellerCount, item.sellerCount);
      continue;
    }
    const merged: WithOptions<T> = {
      ...item,
      name: group.name,
      priceRange: group.priceRange ?? item.priceRange ?? null,
      moreOptions: group.optionCount - 1,
    };
    byGroup.set(group.id, merged);
    cards.push(merged);
  }
  return cards;
}
