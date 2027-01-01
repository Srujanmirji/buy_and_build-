import { zCatalogueFacets, zCategory, zSku } from '@buybuild/contracts/schemas';
import type { CatalogueFacets, Category, Sku } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';
import { basketQueries, shelfQuery, shelfRows, type ShelfFilters, type SkuPage } from './paging';

const parseSku = parsedWith<Sku>(zSku);
const parseCategory = parsedWith<Category>(zCategory);

function listOf<T>(parse: (json: unknown) => T) {
  return (json: unknown): T[] => {
    if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');
    return json.map(parse);
  };
}

/**
 * The products a basket's offers are on, as they look from one pincode.
 *
 * Sellers register the areas they deliver to, so what is on sale depends on
 * where the buyer is. Without a pincode the server sends only the platform's
 * own stock — honest, and less than the buyer could actually order, which is
 * why the screen asks for one.
 *
 * These are the same rows checkout bills from — the website learned the slow
 * way what happens when a shelf keeps its own copy of a price.
 */
export async function listBasketSkus(
  pincode: string | null,
  offerIds: readonly string[],
): Promise<Sku[]> {
  const pages = await Promise.all(
    basketQueries(pincode, offerIds).map((query) =>
      apiRequest(`/v1/catalogue/skus?${query}`, listOf(parseSku), {
        anonymous: true,
        fallbackError: 'Could not load the catalogue.',
      }),
    ),
  );
  // Each request brings every offer on its products, so two can bring the same product.
  return shelfRows(pages.map((rows) => ({ rows, total: rows.length })));
}

/** One page of the shelf, searched and filtered on the server. */
export function getShelfPage(
  filters: ShelfFilters,
  offset: number,
  signal?: AbortSignal,
): Promise<SkuPage> {
  return apiRequest(
    `/v1/catalogue/skus?${shelfQuery(filters, offset)}`,
    (json, response) => {
      const cards = response.headers.get('X-Card-Count');
      return {
        rows: listOf(parseSku)(json),
        total: Number(response.headers.get('X-Total-Count')) || 0,
        // Never NaN: it is not equal to itself, so a query answering it redraws its screen without end.
        cards: cards === null ? undefined : Number(cards),
      };
    },
    { anonymous: true, signal, fallbackError: 'Could not load the catalogue.' },
  );
}

/** The types, brands and sellers to filter by, each with its count of cards. No phone numbers: id, name and count. */
export function getFacets(filters: ShelfFilters, signal?: AbortSignal): Promise<CatalogueFacets> {
  // The shelf's own query: the server reads the filters and ignores the page and the order.
  return apiRequest(`/v1/catalogue/facets?${shelfQuery(filters, 0)}`, parsedWith(zCatalogueFacets), {
    anonymous: true,
    signal,
    fallbackError: 'Could not load the filters.',
  });
}

/** One product, or several: a row for every seller who reaches this pincode. A code missing from the answer is no longer sold. */
export function getProduct(skuCode: string | readonly string[], pincode: string | null): Promise<Sku[]> {
  const codes = [skuCode].flat().map(encodeURIComponent).join(',');
  const where = pincode === null ? '' : `&pincode=${encodeURIComponent(pincode)}`;
  return apiRequest(
    `/v1/catalogue/skus?code=${codes}${where}`,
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
