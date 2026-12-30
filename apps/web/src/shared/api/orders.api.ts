import { apiFetch } from './api-origin';
import { problemError, UnreadableResponseError } from './problem';
import { zCatalogueFacets, zOrder, zOrderQuote, zPaymentIntent, zSku } from '@buybuild/contracts/schemas';
import type {
  CatalogueFacets,
  ConfirmPaymentRequest,
  Order,
  OrderQuote,
  OrderQuoteRequest,
  PaymentIntent,
  PlaceOrderRequest,
  Sku,
} from '@buybuild/contracts/types';

/**
 * Materials catalogue and orders, from the server.
 *
 * Nothing here sends a price. The server prices every order from its own
 * catalogue, so the only honest thing the browser can do is ask what things
 * cost and show that.
 */
async function request<T>(
  path: string,
  init: RequestInit,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, fallback);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new UnreadableResponseError();
  }
  return parsed.data;
}

/**
 * Validates an array element by element.
 *
 * Hand-rolled for the same reason as the listings client: zod is not a frontend
 * dependency, it only arrives transitively through the contracts package, and
 * importing it directly is how a build breaks later for no visible reason.
 */
function arrayOf<T>(item: { safeParse: (value: unknown) => { success: boolean; data?: T } }) {
  return {
    safeParse(value: unknown) {
      if (!Array.isArray(value)) return { success: false as const };
      const out: T[] = [];
      for (const entry of value) {
        const parsed = item.safeParse(entry);
        if (!parsed.success || parsed.data === undefined) return { success: false as const };
        out.push(parsed.data);
      }
      return { success: true as const, data: out };
    },
  };
}

/**
 * The catalogue as it looks from one pincode.
 *
 * Sellers register the areas they deliver to, so what is on sale depends on
 * where the buyer is. Without a pincode the server sends only the platform's
 * own stock — which is honest, and less than the buyer could actually order.
 */
export function fetchCatalogue(pincode?: string): Promise<Sku[]> {
  const query = pincode ? `?pincode=${encodeURIComponent(pincode)}` : '';

  return request(
    `/v1/catalogue/skus${query}`,
    {},
    arrayOf(zSku),
    'Could not load the materials catalogue.',
  );
}

/**
 * What placing this basket at this pincode would charge, from the same code
 * that prices the order. Writes nothing; a 409 is the refusal placing would get.
 */
export function quoteOrder(quote: OrderQuoteRequest): Promise<OrderQuote> {
  return request(
    '/v1/orders/quote',
    { body: JSON.stringify(quote), headers: { 'Content-Type': 'application/json' }, method: 'POST' },
    zOrderQuote,
    'Could not work out delivery.',
  );
}

/**
 * Places an order. `idempotencyKey` names this checkout attempt: sent again
 * after a dropped connection, it returns the order already placed instead of
 * creating a second one.
 */
export function placeOrder(order: PlaceOrderRequest, idempotencyKey: string): Promise<Order> {
  return request(
    '/v1/orders',
    {
      body: JSON.stringify(order),
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      method: 'POST',
    },
    zOrder,
    'Could not place your order.',
  );
}

export function fetchMyOrders(): Promise<Order[]> {
  return request('/v1/orders', {}, arrayOf(zOrder), 'Could not load your orders.');
}

/**
 * Opens a payment for an order that has already been placed.
 *
 * Throws when payments are not switched on — merchant KYC is still in
 * progress — so checkout can fall back to collecting on delivery rather than
 * showing a broken pay button.
 */
export function startOrderPayment(orderCode: string): Promise<PaymentIntent> {
  return request(
    `/v1/orders/${encodeURIComponent(orderCode)}/payment`,
    { method: 'POST' },
    zPaymentIntent,
    'Could not start the payment.',
  );
}

/**
 * Cancels an order nobody has paid for. The server ends any payment window
 * open at Cashfree first, and refuses (409) if a payment is still going
 * through or the order turns out to be paid.
 */
export function cancelOrder(orderCode: string): Promise<Order> {
  return request(
    `/v1/orders/${encodeURIComponent(orderCode)}/cancel`,
    { method: 'POST' },
    zOrder,
    'Could not cancel the order.',
  );
}

/**
 * Asks the server whether the order is paid. The server asks Cashfree before
 * believing it; nothing here decides that a payment happened.
 */
export function confirmOrderPayment(input: ConfirmPaymentRequest): Promise<Order> {
  return request(
    '/v1/orders/payment/confirm',
    {
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    },
    zOrder,
    'Could not confirm the payment.',
  );
}

export type CatalogueSort = 'relevance' | 'price_asc' | 'price_desc';

/** What a shelf asks the server for. Every field optional: none is everything. */
export interface CatalogueQuery {
  pincode?: string;
  q?: string;
  category?: string;
  /** Sub-categories inside the category, e.g. opc and ppc in cement. */
  subcategories?: string[];
  brands?: string[];
  /** Only products these sellers, by id, sell here. */
  sellers?: string[];
  inStock?: boolean;
  /** Price bounds with GST, in paise, as the cards show prices. */
  minPricePaise?: number;
  maxPricePaise?: number;
  sort?: CatalogueSort;
  codes?: string[];
  offerIds?: string[];
  limit?: number;
  offset?: number;
}

export function catalogueSearch(query: CatalogueQuery): string {
  const params = new URLSearchParams();
  if (query.pincode) params.set('pincode', query.pincode);
  if (query.q) params.set('q', query.q);
  if (query.category) params.set('category', query.category);
  if (query.subcategories?.length) params.set('subcategory', query.subcategories.join(','));
  if (query.brands?.length) params.set('brand', query.brands.join(','));
  if (query.sellers?.length) params.set('seller', query.sellers.join(','));
  if (query.inStock) params.set('inStock', 'true');
  if (query.minPricePaise !== undefined) params.set('minPrice', String(query.minPricePaise));
  if (query.maxPricePaise !== undefined) params.set('maxPrice', String(query.maxPricePaise));
  if (query.sort && query.sort !== 'relevance') params.set('sort', query.sort);
  if (query.codes?.length) params.set('code', query.codes.join(','));
  if (query.offerIds?.length) params.set('offerIds', query.offerIds.join(','));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.offset) params.set('offset', String(query.offset));
  const search = params.toString();
  return search ? `?${search}` : '';
}

/**
 * The categories and brands to filter by, each with how many cards it would
 * show under the rest of the query. With `allBrands`, brands from every
 * category rather than the one chosen.
 */
export async function fetchCatalogueFacets(
  query: CatalogueQuery,
  { allBrands = false, signal }: { allBrands?: boolean; signal?: AbortSignal } = {},
): Promise<CatalogueFacets> {
  // The shelf's filters only: no sort, paging or named products.
  const search = catalogueSearch({
    pincode: query.pincode,
    q: query.q,
    category: query.category,
    subcategories: query.subcategories,
    brands: query.brands,
    sellers: query.sellers,
    inStock: query.inStock,
    minPricePaise: query.minPricePaise,
    maxPricePaise: query.maxPricePaise,
  });
  const extra = allBrands ? `${search ? '&' : '?'}allBrands=true` : '';
  const response = await apiFetch(`/v1/catalogue/facets${search}${extra}`, { credentials: 'include', signal });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not load the filters.');

  const parsed = zCatalogueFacets.safeParse(json);
  if (!parsed.success) throw new UnreadableResponseError();
  return parsed.data;
}

/**
 * Part of the catalogue, filtered and paged on the server, with how many
 * products match in all — what "Showing 24 of 613" reads.
 *
 * The total arrives in a header so the body stays the bare array older
 * clients read; without the header (an API older than paging) it is the
 * number of products that came back.
 */
export async function fetchCataloguePage(
  query: CatalogueQuery,
  headers?: HeadersInit,
  signal?: AbortSignal,
): Promise<{ items: Sku[]; total: number; cardTotal: number }> {
  const response = await apiFetch(`/v1/catalogue/skus${catalogueSearch(query)}`, {
    credentials: 'include',
    headers,
    signal,
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not load the materials catalogue.');

  const parsed = arrayOf(zSku).safeParse(json);
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  const header = Number(response.headers.get('X-Total-Count'));
  const total = Number.isInteger(header) && header >= 0 ? header : new Set(parsed.data.map((sku) => sku.id)).size;
  // How many cards those products make, options of one product counted once.
  // An older server sends no such header; its products are its cards.
  const cards = Number(response.headers.get('X-Card-Count') ?? Number.NaN);
  const cardTotal = Number.isInteger(cards) && cards >= 0 ? cards : total;
  return { items: parsed.data, total, cardTotal };
}
