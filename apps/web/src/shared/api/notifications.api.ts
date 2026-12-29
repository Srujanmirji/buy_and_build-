import { zNotificationPage } from '@buybuild/contracts/schemas';
import type { NotificationPage } from '@buybuild/contracts/types';
import { problemFrom } from './problem';
import { apiFetch } from './api-origin';

const BASE = '/v1/notifications';

/** One page of the signed-in account's inbox, newest first, with the unread count across all of it. */
export async function fetchNotifications(page = 1, limit = 20): Promise<NotificationPage> {
  const response = await apiFetch(`${BASE}?page=${page}&limit=${limit}`, {
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not load your notifications.');

  const parsed = zNotificationPage.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const response = await apiFetch(`${BASE}/${encodeURIComponent(notificationId)}/read`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not mark this notification as read.');
}

export async function markAllNotificationsRead(): Promise<void> {
  const response = await apiFetch(`${BASE}/read-all`, { method: 'POST', credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not mark your notifications as read.');
}
