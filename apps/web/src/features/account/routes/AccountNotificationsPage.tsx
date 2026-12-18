import { NotificationsInbox } from '../components/NotificationsInbox';

export const meta = () => [{ title: 'Notifications — Buy N Build' }];

export function AccountNotificationsPage() {
  return <NotificationsInbox />;
}

// Route module: the framework renders the default export for this path.
export default AccountNotificationsPage;
