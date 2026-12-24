import { dealSearch } from '@/features/estate/deals';
import { useListings } from '@/features/estate/useListings';
import { newestHomes } from './homeListings';

/** The newest homes in a city, for sale and for rent: the search answers one of the two at a time. */
export function useNewestHomes(cityName: string, isEnabled: boolean) {
  const buy = dealSearch('buy', cityName);
  const rent = dealSearch('rent', cityName);
  const queries = [
    useListings(buy.purpose, buy.filters, isEnabled),
    useListings(rent.purpose, rent.filters, isEnabled),
  ];
  const homes = newestHomes(queries.flatMap((query) => query.data?.items ?? []));
  const failed = queries.find((query) => query.isError && query.data === undefined);
  // One of the two failing still leaves homes to show.
  const error = homes.featured ? null : (failed?.error ?? null);
  return {
    ...homes,
    error,
    /** A reload that failed while the page still has something to show: it may be out of date. */
    refreshError: error ? null : (queries.find((query) => query.isError)?.error ?? null),
    isLoading:
      queries.some((query) => query.isPending) ||
      (!homes.featured && failed !== undefined && queries.some((query) => query.isFetching)),
    refetch: () => Promise.all(queries.map((query) => query.refetch())),
  };
}
