import { ProfileForm } from '../components/ProfileForm';

export const meta = () => [{ title: 'Profile — Buy N Build' }];

export function AccountProfilePage() {
  return <ProfileForm />;
}

// Route module: the framework renders the default export for this path.
export default AccountProfilePage;
