import { SavedListings } from '../components/SavedListings';

export const meta = () => [{ title: 'Saved properties — Buy N Build' }];

export function AccountSavedPage() {
  return <SavedListings />;
}

// Route module: the framework renders the default export for this path.
export default AccountSavedPage;
