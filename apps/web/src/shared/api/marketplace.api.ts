import {
  zMaterialEnquiryListResult,
  zMaterialEnquiryResult,
  zNearbySellerList,
  zProductOptions,
  zSellerEnquiryPage,
  zSellerStorePage,
  zStockingSellerList,
} from '@buybuild/contracts/schemas';
import type {
  MaterialEnquiryListRequest,
  MaterialEnquiryListResult,
  MaterialEnquiryRequest,
  MaterialEnquiryResult,
  NearbySellerList,
  ProductOptions,
  SellerStorePage,
  StockingSellerList,
} from '@buybuild/contracts/types';
import { apiFetch } from './api-origin';
import { problemFrom } from './problem';

/**
 * The materials marketplace while ordering is switched off: who sells near
 * the buyer, each seller's page, and enquiries to them.
 *
 * Seller cards show ranges; a product's own page lists each seller's price,
 * stock and dispatch time. Nothing here sends a phone number: an enquiry
 * carries the buyer's from their account, on the server.
 */
async function read<T>(
  path: string,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  if (!response.ok) throw await problemFrom(response, fallback);

  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success || parsed.data === undefined) {
    throw new Error('The server returned an unexpected response.');
  }
  return parsed.data;
}

/** The sellers who deliver to this pincode, each with three products. */
export function fetchSellersNearby(pincode: string): Promise<NearbySellerList> {
  return read(
    `/v1/catalogue/sellers?pincode=${encodeURIComponent(pincode)}`,
    zNearbySellerList,
    'Could not load the sellers near you.',
  );
}

export interface SellerShopQuery {
  pincode: string;
  category?: string | null;
  page?: number;
  limit?: number;
}

/** One seller's page: everything they sell to this pincode, a page at a time. */
export function fetchSellerShop(
  sellerId: string,
  query: SellerShopQuery,
  headers?: HeadersInit,
): Promise<SellerStorePage> {
  const params = new URLSearchParams({ pincode: query.pincode });
  if (query.category) params.set('category', query.category);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));

  return read(
    `/v1/catalogue/sellers/${encodeURIComponent(sellerId)}?${params}`,
    zSellerStorePage,
    'Could not load this seller.',
    { headers },
  );
}

/** How many buyers this approved seller has not called back yet. Refused for anybody else. */
export async function fetchWaitingEnquiryCount(): Promise<number> {
  const page = await read(
    '/v1/seller/enquiries?status=new&limit=1',
    zSellerEnquiryPage,
    'Could not load your enquiries.',
  );
  return page.newCount;
}

/** The options of the product this one belongs to, for the pickers on its page. */
export function fetchProductOptions(skuCode: string): Promise<ProductOptions> {
  return read(
    `/v1/catalogue/skus/${encodeURIComponent(skuCode)}/options`,
    zProductOptions,
    'Could not load the options for this product.',
  );
}

/**
 * The sellers near this pincode who sell a product, cheapest first, each with
 * their price before GST, stock and dispatch time.
 */
export function fetchSellersStocking(skuCode: string, pincode: string): Promise<StockingSellerList> {
  return read(
    `/v1/catalogue/skus/${encodeURIComponent(skuCode)}/sellers?pincode=${encodeURIComponent(pincode)}`,
    zStockingSellerList,
    'Could not load the sellers for this product.',
  );
}

/** Sends an enquiry to the sellers picked. Needs a signed-in buyer. */
export function sendMaterialEnquiry(enquiry: MaterialEnquiryRequest): Promise<MaterialEnquiryResult> {
  return read('/v1/materials/enquiries', zMaterialEnquiryResult, 'Could not send your enquiry.', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(enquiry),
  });
}

/** Sends "Your list": one enquiry to each shop, for what it sells. Needs a signed-in buyer. */
export function sendMaterialEnquiryList(enquiry: MaterialEnquiryListRequest): Promise<MaterialEnquiryListResult> {
  return read('/v1/materials/enquiry-lists', zMaterialEnquiryListResult, 'Could not send your list.', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(enquiry),
  });
}
