import { RevealedContacts } from '../components/RevealedContacts';

export const meta = () => [{ title: 'Contacts — Buy N Build' }];

export function AccountContactsPage() {
  return <RevealedContacts />;
}

// Route module: the framework renders the default export for this path.
export default AccountContactsPage;
