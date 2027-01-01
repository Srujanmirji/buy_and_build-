import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getProductOptions,
  getSellerShop,
  listSellersNearby,
  listSellersStocking,
  listMyEnquiries,
  sendMaterialEnquiry,
  sendMaterialEnquiryList,
} from './marketplace.client';
import { removeItems } from './materialList';
import { nextSentPage, sentEnquiries } from './myEnquiries';
import { materialListStore } from './useMaterialList';
import { nearbySellersState } from './nearbySellers';
import { productSellersState, type SellerPricing, type SellerSort } from './sellerOffers';
import { shopState } from './shopState';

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
    queryFn: ({ pageParam, signal }) =>
      getSellerShop(sellerId, { pincode: pincode as string, category, page: pageParam }, signal),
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
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendMaterialEnquiry,
    // Not returned: the answer shows without waiting for My enquiries to load again.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-material-enquiries'] });
    },
  });
}

/** The list's send. What reached a shop leaves the list even if the sheet was closed meanwhile. */
export function useSendEnquiryList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendMaterialEnquiryList,
    onSuccess: ({ shops }) => {
      const done = shops.flatMap((shop) => [...shop.sent, ...shop.alreadyAsked]);
      void materialListStore.change((list) => removeItems(list, done));
      // Not returned: the answer shows without waiting for either page to load again.
      void queryClient.invalidateQueries({ queryKey: ['my-material-enquiries'] });
      // Who sells what may have changed, which is why a shop can be unavailable.
      void queryClient.invalidateQueries({ queryKey: ['listed-products'] });
    },
  });
}

export function useMyEnquiries(userId: string | null) {
  return useInfiniteQuery({
    queryKey: ['my-material-enquiries', userId],
    queryFn: ({ pageParam }) => listMyEnquiries(pageParam),
    initialPageParam: 1,
    getNextPageParam: nextSentPage,
    select: (data) => sentEnquiries(data.pages),
    enabled: userId !== null,
  });
}

/** The sellers near the buyer as cards, or why there are none to show. */
export function useNearbySellers(pincode: string | null) {
  const query = useSellersNearby(pincode);
  return { state: nearbySellersState(pincode, query), retry: () => void query.refetch() };
}

/** A product's sellers as cards to compare, cheapest first until another sort is chosen. */
export function useProductSellers(skuCode: string, pincode: string | null, pricing: Omit<SellerPricing, 'sort'>) {
  const query = useSellersStocking(skuCode, pincode);
  const [sort, setSort] = useState<SellerSort>('price_asc');
  return {
    state: productSellersState(pincode, query, { ...pricing, sort }),
    sort,
    setSort,
    retry: () => void query.refetch(),
  };
}

/** Which answer a shop's page is showing, read from the whole shop rather than one category of it. */
export function useShopState(sellerId: string, pincode: string | null) {
  const query = useSellerShop(sellerId, pincode, null);
  return {
    state: shopState(pincode, { data: query.data?.pages[0], error: query.error }),
    retry: () => void query.refetch(),
  };
}
