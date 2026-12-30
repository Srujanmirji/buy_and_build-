import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useHiddenCodes, useSkipHiddenPages } from '@/features/reveals/useHiddenCodes';
import { visiblePages } from '@/lib/pages';
import type { ExpertFilters } from './expertSearch';
import { getProfessional, searchExperts } from './experts.client';

/**
 * The experts a page at a time; `data` is every loaded page as one list, without
 * the businesses of people the user blocked.
 */
export function useExpertPages(filters: ExpertFilters, isReady: boolean) {
  const { providers: hidden } = useHiddenCodes();
  const query = useInfiniteQuery({
    queryKey: ['experts', filters],
    queryFn: ({ pageParam, signal }) => searchExperts(filters, pageParam, signal),
    enabled: isReady,
    initialPageParam: 0,
    getNextPageParam: (_last, pages) =>
      visiblePages(pages.map(coded), new Set()).nextOffset ?? undefined,
    select: (data) => visiblePages(data.pages.map(coded), hidden),
  });
  useSkipHiddenPages(query);
  return query;
}

/** The paging helpers know a row by its `listingCode`. */
function coded(page: Awaited<ReturnType<typeof searchExperts>>) {
  return {
    ...page,
    items: page.items.map((card) => ({ ...card, listingCode: card.provider.listingCode })),
  };
}

export function useProfessional(listingCode: string) {
  return useQuery({
    queryKey: ['professional', listingCode],
    queryFn: () => getProfessional(listingCode),
    enabled: listingCode !== '',
  });
}
