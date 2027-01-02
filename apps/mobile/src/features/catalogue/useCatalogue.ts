import { useState } from 'react';
import { infiniteQueryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocation } from '@/features/location/locationStore';
import { getFacets, getProduct, getShelfPage, listBasketSkus, listCategories } from './catalogue.client';
import { nextOffset, offersToAsk, shelfQuery, shelfRows, type ShelfFilters } from './paging';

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

type ShelfSearch = Omit<ShelfFilters, 'pincode'>;

/** One cache for the rows and for their count, so the count costs no request of its own. */
const shelfOptions = (filters: ShelfFilters) =>
  infiniteQueryOptions({
    // The request itself, so a shelf with no choices and one with none ticked are one entry.
    queryKey: ['shelf', filters.pincode, shelfQuery(filters, 0)],
    queryFn: ({ pageParam, signal }) => getShelfPage(filters, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => nextOffset(last, offset),
  });

/** The shelf a page at a time; `data` is every loaded page as one list of rows. */
export function useShelf(search: ShelfSearch) {
  const { pincode } = useLocation();

  return useInfiniteQuery({
    ...shelfOptions({ pincode, ...search }),
    select: (data) => shelfRows(data.pages),
  });
}

/** How many cards the same search makes: "4 products". */
export function useShelfCount(search: ShelfSearch, isWanted = true) {
  const { pincode } = useLocation();

  return useInfiniteQuery({
    ...shelfOptions({ pincode, ...search }),
    select: (data) => data.pages[0]?.cards,
    enabled: isWanted,
  });
}

/** What there is to filter by, counted under the other filters. The old counts stay while new ones load, but never another search's. */
export function useFacets(search: ShelfSearch, isWanted: boolean) {
  const { pincode } = useLocation();
  const words = search.q.trim();

  return useQuery({
    queryKey: ['catalogue-facets', words, pincode, shelfQuery({ pincode, ...search }, 0)],
    queryFn: ({ signal }) => getFacets({ pincode, ...search }, signal),
    placeholderData: (previous, query) => (query?.queryKey[1] === words ? previous : undefined),
    enabled: isWanted,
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

/** Every offer on the products on "Your list", here. Removing one of them asks for nothing new. */
export function useListedProducts(skuCodes: readonly string[]) {
  const { pincode } = useLocation();
  const [asked, setAsked] = useState<readonly string[]>([]);
  const codes = offersToAsk(asked, skuCodes);
  if (codes !== asked) setAsked(codes);

  return useQuery({
    queryKey: ['listed-products', pincode, codes],
    queryFn: () => getProduct(codes, pincode),
    enabled: codes.length > 0,
  });
}

export function useCategories() {
  return useQuery({ queryKey: ['catalogue-categories'], queryFn: listCategories });
}
