import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enquiryPages, nextEnquiryPage, type EnquiryStatus } from './enquiries';
import { fetchEnquiries, fetchMyShop, setEnquiryStatus } from './seller.client';

/** Whether this account has a shop, so its links show only to those who have one. As the website asks it. */
export function useHasShop(userId: string | null): boolean {
  const application = useQuery({
    queryKey: ['seller-application', userId],
    queryFn: fetchMyShop,
    enabled: userId !== null,
  });
  return application.data?.status === 'approved';
}

export function useEnquiries(userId: string | null, status: EnquiryStatus | null) {
  return useInfiniteQuery({
    queryKey: ['seller-enquiries', userId, status],
    queryFn: ({ pageParam, signal }) => fetchEnquiries(status, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: nextEnquiryPage,
    select: (data) => enquiryPages(data.pages),
    enabled: userId !== null,
  });
}

/**
 * Rereads the list each time its screen is opened or returned to, and when the
 * app comes back to the front with it open. The rows stay while it loads.
 */
export function useFreshEnquiries() {
  const queryClient = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      // Joins a read already on its way, such as the screen's first.
      const reread = () =>
        void queryClient.invalidateQueries(
          { queryKey: ['seller-enquiries'] },
          { cancelRefetch: false },
        );
      reread();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') reread();
      });
      return () => subscription.remove();
    }, [queryClient]),
  );
}

/** Marks one, then rereads the list, so the filters and the count agree. */
export function useSetEnquiryStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ enquiryId, status }: { enquiryId: string; status: EnquiryStatus }) =>
      setEnquiryStatus(enquiryId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['seller-enquiries'] }),
  });
}
