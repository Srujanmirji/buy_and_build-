import { NotificationsInbox } from '@/features/notifications/NotificationsInbox';

/** Screen 20, pushed from the bell on Home. Signed out (a deep link) the route guard sends you to sign in first. */
export default function Notifications() {
  return <NotificationsInbox />;
}
