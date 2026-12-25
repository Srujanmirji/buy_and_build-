import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { getPublicListing } from '@/features/estate/estate.client';
import { useHiddenCodes } from '@/features/reveals/useHiddenCodes';
import { ApiError } from '@/lib/api';
import { createPicksStore } from './picksStore';

const store = createPicksStore(SecureStore, 'compare_homes');
const KEY = ['compare-picks'];
const NONE: string[] = [];

/** The picked codes, one live list for the property page, the sheet and the page. A blocked person's is left out. */
export function useComparePicks() {
  const queryClient = useQueryClient();
  const { listings: hidden } = useHiddenCodes();
  const held = useQuery({
    queryKey: KEY,
    queryFn: store.read,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const setPicks = (next: string[]) => {
    queryClient.setQueryData(KEY, next);
    // If the phone cannot keep them, they still hold until the app closes.
    store.save(next).catch(() => undefined);
  };
  return {
    picks: (held.data ?? NONE).filter((code) => !hidden.has(code)),
    /** False until the phone has answered: a change before then would overwrite what it holds. */
    isReady: !held.isPending,
    setPicks,
  };
}

const isGone = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Each picked listing, read as its own page reads it: there are three at most. */
export function useComparedListings(codes: readonly string[]) {
  const results = useQueries({
    queries: codes.map((code) => ({
      queryKey: ['listing', code],
      queryFn: () => getPublicListing(code),
    })),
  });
  return {
    // Offline keeps what was read; a 404 is a listing taken down since.
    listings: results.flatMap((result) =>
      result.data && !isGone(result.error) ? [result.data] : [],
    ),
    gone: codes.filter((_, index) => isGone(results[index]?.error)),
    isLoading: results.some((result) => result.isPending),
    failed: codes.filter((_, index) => {
      const result = results[index];
      return result?.isError && !result.data && !isGone(result.error);
    }),
    retry: () => results.forEach((result) => void (result.isError && result.refetch())),
  };
}
