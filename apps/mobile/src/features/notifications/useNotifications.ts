import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { NotificationPage } from '@buybuild/contracts/types';
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from './notifications.client';

const KEY = 'notifications';

/** The inbox, a page at a time. Off while signed out: the route guard sends that to sign-in. */
export function useNotifications(userId: string | null) {
  return useInfiniteQuery({
    queryKey: [KEY, userId],
    queryFn: ({ pageParam }) => fetchNotifications(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: userId !== null,
  });
}

/**
 * The unread count from the first page, for the bell's badge and Account's
 * row. Both screens stay mounted behind other tabs and pushed screens, so it
 * asks again each time one is back in front; otherwise new notifications would
 * never reach the count.
 */
export function useUnreadCount(userId: string | null): number {
  const inbox = useNotifications(userId);
  const { refetch } = inbox;
  useFocusEffect(
    useCallback(() => {
      if (userId !== null) void refetch();
    }, [userId, refetch]),
  );
  return inbox.data?.pages[0]?.unreadCount ?? 0;
}

type Inbox = InfiniteData<NotificationPage, number>;

/** Marks rows read in the cache, so the dot goes the moment it is tapped. */
function markedRead(inbox: Inbox | undefined, isTarget: (id: string) => boolean, isAll: boolean): Inbox | undefined {
  if (!inbox) return inbox;
  const now = new Date().toISOString();
  let cleared = 0;
  const pages = inbox.pages.map((page) => ({
    ...page,
    items: page.items.map((item) => {
      if (item.readAt !== null || !isTarget(item.id)) return item;
      cleared += 1;
      return { ...item, readAt: now };
    }),
  }));
  return {
    ...inbox,
    // All means all, including pages not loaded yet.
    pages: pages.map((page) => ({ ...page, unreadCount: isAll ? 0 : Math.max(0, page.unreadCount - cleared) })),
  };
}

function useMarkRead<T>(
  send: (input: T) => Promise<void>,
  isTarget: (input: T) => (id: string) => boolean,
  isAll = false,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onMutate: async (input: T) => {
      await queryClient.cancelQueries({ queryKey: [KEY] });
      const before = queryClient.getQueriesData<Inbox>({ queryKey: [KEY] });
      queryClient.setQueriesData<Inbox>({ queryKey: [KEY] }, (inbox) => markedRead(inbox, isTarget(input), isAll));
      return { before };
    },
    // Put the dots back if the server said no; the error is shown by the caller.
    onError: (_error, _input, context) => {
      context?.before.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useMarkNotificationRead() {
  return useMarkRead(markNotificationRead, (id: string) => (rowId) => rowId === id);
}

export function useMarkAllNotificationsRead() {
  return useMarkRead<void>(markAllNotificationsRead, () => () => true, true);
}
