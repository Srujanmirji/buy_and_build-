import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocation } from '@/features/location/locationStore';
import { getProduct, getShelfPage, listCategories, listSkus } from './catalogue.client';
import { nextOffset, shelfRows, type ShelfFilters } from './paging';

/**
 * The whole catalogue, for wherever the buyer is. Cart and checkout only: a
 * screen that browses uses `useShelf`.
 *
 * The pincode belongs in every cache key here: without it, screens would serve
 * each other a shelf from a different town, and the cart would price against it.
 */
export function useCatalogue() {
  const { pincode } = useLocation();

  return useQuery({
    queryKey: ['catalogue', pincode],
    queryFn: () => listSkus(pincode),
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
