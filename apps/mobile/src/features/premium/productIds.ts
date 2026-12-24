import type { ProductIds } from './purchaseFlow';

/**
 * The store product behind each plan. Public by nature (they are shown in the
 * store listing); unset means this build cannot sell, and nothing starts.
 */
export const PRODUCT_IDS: ProductIds = {
  viewer: process.env.EXPO_PUBLIC_IAP_PRODUCT_VIEWER ?? '',
  owner: process.env.EXPO_PUBLIC_IAP_PRODUCT_OWNER ?? '',
};
