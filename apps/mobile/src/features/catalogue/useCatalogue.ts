import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocation } from '@/features/location/locationStore';
import { getProduct, getShelfPage, listBasketSkus, listCategories } from './catalogue.client';
import { nextOffset, offersToAsk, shelfRows, type ShelfFilters } from './paging';

/**
 * The products in a basket, for wherever the buyer is. An empty basket makes
 * no request, and answers with nothing.
 *
 * The pincode belongs in every cache key here: without it, screens would serve
 * each other a shelf from a different town, and the cart would price against it.
 */
export function useBasketSkus(lines: readonly { offerId: string }[]) {
  const { pincode } = useLocation();
  // Adjusted during render, not in an effect, so no render prices a new line
  // against rows that don't have it.
  const [asked, setAsked] = useState<readonly string[]>([]);
  const offerIds = offersToAsk(
    asked,
    lines.map((line) => line.offerId),
  );
  if (offerIds !== asked) setAsked(offerIds);

  return useQuery({
    queryKey: ['basket-skus', pincode, offerIds],
    queryFn: () => listBasketSkus(pincode, offerIds),
  });
}

/** The shelf a page at a time; `data` is every loaded page as one list of rows. */
export function useShelf({ q, category }: Omit<ShelfFilters, 'pincode'>) {
  const { pincode } = useLocation();

  return useInfiniteQuery({
    queryKey: ['shelf', pincode, q, category],
    queryFn: ({ pageParam }) => getShelfPage({ pincode, q, category }, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => nextOffset(last, offset),
    select: (data) => shelfRows(data.pages),
  });
}

/** Every seller's offer on one product, here. */
export function useProduct(skuCode: string) {
  const { pincode } = useLocation();

  return useQuery({
    queryKey: ['product', skuCode, pincode],
    queryFn: () => getProduct(skuCode, pincode),
  });
}

export function useCategories() {
  return useQuery({ queryKey: ['catalogue-categories'], queryFn: listCategories });
}
