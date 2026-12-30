import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { mergeBuilderPages, type BuilderFilters } from './builderSearch';
import { getBuilder, searchBuilders } from './builders.client';

/** The builders list a page at a time; `data` is every loaded page as one list. */
export function useBuilderPages(filters: BuilderFilters) {
  return useInfiniteQuery({
    queryKey: ['builders', filters],
    queryFn: ({ pageParam, signal }) => searchBuilders(filters, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergeBuilderPages(pages).nextOffset ?? undefined,
    select: (data) => mergeBuilderPages(data.pages),
  });
}

export function useBuilder(slug: string) {
  return useQuery({
    queryKey: ['builder', slug],
    queryFn: () => getBuilder(slug),
    enabled: slug !== '',
  });
}
