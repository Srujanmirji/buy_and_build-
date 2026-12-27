import type { NearbySeller, NearbySellerList } from '@buybuild/contracts/types';
import { orderCategories, type ShownCategory } from '../catalogue/categoryList.ts';
import { priceWords } from './productWords.ts';

/**
 * A seller near the buyer, as their card shows them. The server names at most
 * three categories and three products, so neither is everything they sell and
 * neither can filter the list.
 */
export interface NearbySellerCard {
  id: string;
  name: string;
  productCount: number;
  countLabel: string;
  categories: ShownCategory[];
  products: { skuCode: string; name: string; category: string; imageUrl: string | null; price: string; caption?: string }[];
}

export function nearbySellerCards(sellers: readonly NearbySeller[]): NearbySellerCard[] {
  return sellers.map(({ id, businessName, productCount, categories, products }) => ({
    id,
    name: businessName,
    productCount,
    countLabel: `${productCount.toLocaleString('en-IN')} ${productCount === 1 ? 'product' : 'products'}`,
    // One at a time: the app's name for each, in the server's order (most products first).
    categories: categories.flatMap((category) => orderCategories([category])),
    products: products.map(({ skuCode, name, category, imageUrl, priceRange, unit }) => ({
      skuCode,
      name,
      category,
      // A cement bag's photo carries its maker's brand, which we do not show.
      imageUrl: category === 'cement' ? null : imageUrl,
      ...priceWords(priceRange, unit),
    })),
  }));
}

export type NearbySellersState =
  | { kind: 'no-pincode' }
  | { kind: 'loading' }
  | { kind: 'error'; error: Error }
  | { kind: 'empty' }
  | { kind: 'ready'; cards: NearbySellerCard[] };

/** A refresh that fails keeps the sellers already shown. */
export function nearbySellersState(
  pincode: string | null,
  { data, error }: { data: NearbySellerList | undefined; error: Error | null },
): NearbySellersState {
  if (pincode === null) return { kind: 'no-pincode' };
  if (!data) return error ? { kind: 'error', error } : { kind: 'loading' };
  if (data.items.length === 0) return { kind: 'empty' };
  return { kind: 'ready', cards: nearbySellerCards(data.items) };
}
