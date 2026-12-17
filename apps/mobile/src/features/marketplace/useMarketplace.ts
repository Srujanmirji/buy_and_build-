import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import {
  getProductOptions,
  getSellerShop,
  listSellersNearby,
  listSellersStocking,
  sendMaterialEnquiry,
} from './marketplace.client';

/** Sellers who deliver to this pincode. Nothing to ask without one. */
export function useSellersNearby(pincode: string | null) {
  return useQuery({
    queryKey: ['sellers-nearby', pincode],
    queryFn: () => listSellersNearby(pincode as string),
    enabled: pincode !== null,
  });
}

/** A seller's shop, filtered by category, loading more as the list is scrolled. */
export function useSellerShop(sellerId: string, pincode: string | null, category: string | null) {
  return useInfiniteQuery({
    queryKey: ['seller-shop', sellerId, pincode, category],
    queryFn: ({ pageParam }) =>
      getSellerShop(sellerId, { pincode: pincode as string, category, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
    enabled: pincode !== null,
  });
}

export function useSellersStocking(skuCode: string | null, pincode: string | null) {
  return useQuery({
    queryKey: ['sellers-stocking', skuCode, pincode],
    queryFn: () => listSellersStocking(skuCode as string, pincode as string),
    enabled: skuCode !== null && pincode !== null,
  });
}

export function useProductOptions(skuCode: string | null) {
  return useQuery({
    queryKey: ['product-options', skuCode],
    queryFn: () => getProductOptions(skuCode as string),
    enabled: skuCode !== null,
  });
}

export function useSendEnquiry() {
  return useMutation({ mutationFn: sendMaterialEnquiry });
}
