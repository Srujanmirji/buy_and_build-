import { useQuery } from '@tanstack/react-query';
import { listMyOrders } from './orders.client';

/** Keyed by account, so signing out and in as somebody else never shows the last person's orders. */
export function useMyOrders(userId: string | null) {
  return useQuery({
    queryKey: ['my-orders', userId],
    queryFn: listMyOrders,
    enabled: userId !== null,
  });
}
