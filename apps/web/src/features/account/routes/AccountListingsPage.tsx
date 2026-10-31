import { YourListings } from '../components/YourListings';

export const meta = () => [{ title: 'My listings — Buy N Build' }];

export function AccountListingsPage() {
  return <YourListings />;
}

// Route module: the framework renders the default export for this path.
export default AccountListingsPage;
