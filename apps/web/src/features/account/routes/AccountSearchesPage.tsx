import { SavedSearches } from '../components/SavedSearches';

export const meta = () => [{ title: 'Saved searches — Buy N Build' }];

export function AccountSearchesPage() {
  return <SavedSearches />;
}

// Route module: the framework renders the default export for this path.
export default AccountSearchesPage;
