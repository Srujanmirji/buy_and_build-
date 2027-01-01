import {
  zMaterialEnquiryListResult,
  zMaterialEnquiryResult,
  zMyMaterialEnquiryPage,
  zNearbySellerList,
  zProductOptions,
  zSellerStorePage,
  zStockingSellerList,
} from '@buybuild/contracts/schemas';
import type {
  MaterialEnquiryListRequest,
  MaterialEnquiryListResult,
  MaterialEnquiryRequest,
  MaterialEnquiryResult,
  MyMaterialEnquiryPage,
  NearbySellerList,
  ProductOptions,
  SellerStorePage,
  StockingSellerList,
} from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';

/**
 * The materials marketplace: sellers near the buyer, a seller's own shop, who
 * stocks a product, and the enquiry that reaches them.
 *
 * Shelves and seller pages show ranges with GST, worked out on the server. A
 * product's own page lists each seller's price (before GST), stock and
 * dispatch time, as the website does. No phone number comes back from any
 * of these: that is what an enquiry is for.
 */
export function listSellersNearby(pincode: string): Promise<NearbySellerList> {
  return apiRequest(
    `/v1/catalogue/sellers?pincode=${encodeURIComponent(pincode)}`,
    parsedList(zNearbySellerList),
    { anonymous: true, fallbackError: 'Could not load the shops near you.' },
  );
}

export interface SellerShopQuery {
  pincode: string;
  category: string | null;
  page: number;
}

/** One seller's products that reach this pincode, a page at a time. */
export function getSellerShop(
  sellerId: string,
  query: SellerShopQuery,
  signal?: AbortSignal,
): Promise<SellerStorePage> {
  const params = [`pincode=${encodeURIComponent(query.pincode)}`, `page=${query.page}`, 'limit=24'];
  if (query.category) params.push(`category=${encodeURIComponent(query.category)}`);

  return apiRequest(
    `/v1/catalogue/sellers/${encodeURIComponent(sellerId)}?${params.join('&')}`,
    parsedWith<SellerStorePage>(zSellerStorePage),
    { anonymous: true, signal, fallbackError: 'Could not load this shop.' },
  );
}

/** The options of the product this one belongs to (8 mm, 10 mm…), for the pickers on its page. */
export function getProductOptions(skuCode: string): Promise<ProductOptions> {
  return apiRequest(
    `/v1/catalogue/skus/${encodeURIComponent(skuCode)}/options`,
    parsedWith<ProductOptions>(zProductOptions),
    { anonymous: true, fallbackError: 'Could not load the options for this product.' },
  );
}

/** Who sells this product to this pincode, cheapest first, each with their price, stock and dispatch time. */
export function listSellersStocking(skuCode: string, pincode: string): Promise<StockingSellerList> {
  return apiRequest(
    `/v1/catalogue/skus/${encodeURIComponent(skuCode)}/sellers?pincode=${encodeURIComponent(pincode)}`,
    parsedList(zStockingSellerList),
    { anonymous: true, fallbackError: 'Could not load the shops for this product.' },
  );
}

/**
 * Sends the enquiry as the signed-in buyer. Their name and number come from
 * the account on the server; the request carries neither.
 */
export function sendMaterialEnquiry(
  enquiry: MaterialEnquiryRequest,
): Promise<MaterialEnquiryResult> {
  return apiRequest(
    '/v1/materials/enquiries',
    parsedWith<MaterialEnquiryResult>(zMaterialEnquiryResult),
    {
      method: 'POST',
      body: enquiry,
      fallbackError: 'Could not send your enquiry.',
    },
  );
}

/** One enquiry per shop for everything it sells from the list. */
export function sendMaterialEnquiryList(request: MaterialEnquiryListRequest): Promise<MaterialEnquiryListResult> {
  return apiRequest('/v1/materials/enquiry-lists', parsedWith<MaterialEnquiryListResult>(zMaterialEnquiryListResult), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not send your enquiry.',
  });
}

/** What the signed-in buyer has sent, newest first. Shops come with a name only, never a number. */
export function listMyEnquiries(page: number): Promise<MyMaterialEnquiryPage> {
  return apiRequest(
    `/v1/materials/enquiries?page=${page}&limit=20`,
    parsedWith<MyMaterialEnquiryPage>(zMyMaterialEnquiryPage),
    { fallbackError: 'Could not load your enquiries.' },
  );
}
