import { zCategory, zSku } from '@buybuild/contracts/schemas';
import type { Category, Sku } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';
import { shelfQuery, type ShelfFilters, type SkuPage } from './paging';

const parseSku = parsedWith<Sku>(zSku);
const parseCategory = parsedWith<Category>(zCategory);

function listOf<T>(parse: (json: unknown) => T) {
  return (json: unknown): T[] => {
    if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');
    return json.map(parse);
  };
}

/**
 * The catalogue as it looks from one pincode.
 *
 * Sellers register the areas they deliver to, so what is on sale depends on
 * where the buyer is. Without a pincode the server sends only the platform's
 * own stock — honest, and less than the buyer could actually order, which is
 * why the screen asks for one.
 *
 * These are the same rows checkout bills from — the website learned the slow
 * way what happens when a shelf keeps its own copy of a price.
 *
 * ponytail: the whole catalogue in one response, for cart and checkout only,
 * which are closed while MATERIALS_ORDERING is off. Before it is turned on,
 * they should ask for the basket's own offers with `offerIds`.
 */
export function listSkus(pincode: string | null): Promise<Sku[]> {
  return apiRequest(
    `/v1/catalogue/skus${pincode === null ? '' : `?pincode=${encodeURIComponent(pincode)}`}`,
    listOf(parseSku),
    { anonymous: true, fallbackError: 'Could not load the catalogue.' },
  );
}

/** One page of the shelf, searched and filtered on the server. */
export function getShelfPage(filters: ShelfFilters, offset: number): Promise<SkuPage> {
  return apiRequest(
    `/v1/catalogue/skus?${shelfQuery(filters, offset)}`,
    (json, response) => ({
      rows: listOf(parseSku)(json),
      total: Number(response.headers.get('X-Total-Count')) || 0,
    }),
    { anonymous: true, fallbackError: 'Could not load the catalogue.' },
  );
}

/** One product: a row for every seller who reaches this pincode. Empty if it is no longer sold. */
export function getProduct(skuCode: string, pincode: string | null): Promise<Sku[]> {
  const where = pincode === null ? '' : `&pincode=${encodeURIComponent(pincode)}`;
  return apiRequest(
    `/v1/catalogue/skus?code=${encodeURIComponent(skuCode)}${where}`,
    listOf(parseSku),
    { anonymous: true, fallbackError: 'Could not load this product.' },
  );
}

/** The admin's own list, so a category added tomorrow needs no new app. */
export function listCategories(): Promise<Category[]> {
  return apiRequest('/v1/catalogue/categories', listOf(parseCategory), {
    anonymous: true,
    fallbackError: 'Could not load the categories.',
  });
}
