import { OrderHistory } from '../components/OrderHistory';

export const meta = () => [{ title: 'Orders — Buy N Build' }];

export function AccountOrdersPage() {
  return <OrderHistory />;
}

// Route module: the framework renders the default export for this path.
export default AccountOrdersPage;
