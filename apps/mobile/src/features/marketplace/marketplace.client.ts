import {
  zMaterialEnquiryResult,
  zNearbySellerList,
  zSellerStorePage,
  zStockingSellerList,
} from '@buybuild/contracts/schemas';
import type {
  MaterialEnquiryRequest,
  MaterialEnquiryResult,
  NearbySellerList,
  SellerStorePage,
  StockingSellerList,
} from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/**
 * The materials marketplace: sellers near the buyer, a seller's own shop, who
 * stocks a product, and the enquiry that reaches them.
 *
 * Every price here is a range with GST, worked out on the server, so the app
 * and the website show the same figures and no exact price leaves it.
 */
export function listSellersNearby(pincode: string): Promise<NearbySellerList> {
  return apiRequest(
    `/v1/catalogue/sellers?pincode=${encodeURIComponent(pincode)}`,
    parsedWith<NearbySellerList>(zNearbySellerList),
    { anonymous: true, fallbackError: 'Could not load the sellers near you.' },
  );
}

export interface SellerShopQuery {
  pincode: string;
  category: string | null;
  page: number;
}

/** One seller's products that reach this pincode, a page at a time. */
export function getSellerShop(sellerId: string, query: SellerShopQuery): Promise<SellerStorePage> {
  const params = [`pincode=${encodeURIComponent(query.pincode)}`, `page=${query.page}`, 'limit=24'];
  if (query.category) params.push(`category=${encodeURIComponent(query.category)}`);

  return apiRequest(
    `/v1/catalogue/sellers/${encodeURIComponent(sellerId)}?${params.join('&')}`,
    parsedWith<SellerStorePage>(zSellerStorePage),
    { anonymous: true, fallbackError: 'Could not load this seller.' },
  );
}

/** Who sells this product to this pincode: names only, never their prices. */
export function listSellersStocking(skuCode: string, pincode: string): Promise<StockingSellerList> {
  return apiRequest(
    `/v1/catalogue/skus/${encodeURIComponent(skuCode)}/sellers?pincode=${encodeURIComponent(pincode)}`,
    parsedWith<StockingSellerList>(zStockingSellerList),
    { anonymous: true, fallbackError: 'Could not load the sellers for this product.' },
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
