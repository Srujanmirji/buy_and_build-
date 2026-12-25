import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { createRecentStore } from './recentStore';

/** Sign-out clears it (`sessionContext`), account deletion included. */
export const recentStore = createRecentStore(SecureStore, 'recent_homes');

const KEY = ['recent-homes'];

/** The codes this phone opened lately, newest first. */
export function useRecentCodes() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: recentStore.read, staleTime: 0 });
  const clear = () => {
    queryClient.setQueryData(KEY, []);
    recentStore.clear().catch(() => undefined);
  };
  return { codes: query.data, clear };
}

/** Remembers a property page as it opens. A phone that cannot keep it says nothing. */
export function useRecordViewed(listingCode: string | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!listingCode) return;
    recentStore
      .add(listingCode, Date.now())
      .then(() => queryClient.invalidateQueries({ queryKey: KEY }))
      .catch(() => undefined);
  }, [listingCode, queryClient]);
}
