import { zNotificationPage } from '@buybuild/contracts/schemas';
import type { NotificationPage } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

export const PAGE_SIZE = 20;

export function fetchNotifications(page: number): Promise<NotificationPage> {
  return apiRequest(`/v1/notifications?page=${page}&limit=${PAGE_SIZE}`, parsedWith(zNotificationPage), {
    fallbackError: 'Could not load your notifications.',
  });
}

/** 204, no body. Marking twice, or someone else's, is harmless. */
export function markNotificationRead(id: string): Promise<void> {
  return apiRequest(`/v1/notifications/${encodeURIComponent(id)}/read`, () => undefined, {
    method: 'POST',
    fallbackError: 'Could not mark it read.',
  });
}

export function markAllNotificationsRead(): Promise<void> {
  return apiRequest('/v1/notifications/read-all', () => undefined, {
    method: 'POST',
    fallbackError: 'Could not mark them read. Try again.',
  });
}
