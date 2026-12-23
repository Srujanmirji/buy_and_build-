import { NotificationsInbox } from '@/features/notifications/NotificationsInbox';

/**
 * Screen 20 again, opened from Account in any section, so Back returns there.
 * Named apart from Home's `/notifications`: a second route with that path
 * would make links with no section around them open Materials.
 */
export default function AccountInbox() {
  return <NotificationsInbox />;
}
