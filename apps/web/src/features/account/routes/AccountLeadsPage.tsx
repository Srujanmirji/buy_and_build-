import { ReceivedReveals } from '../components/ReceivedReveals';

export const meta = () => [{ title: 'Leads — Buy N Build' }];

export function AccountLeadsPage() {
  return <ReceivedReveals />;
}

// Route module: the framework renders the default export for this path.
export default AccountLeadsPage;
