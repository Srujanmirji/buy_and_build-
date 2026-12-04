import { BlockedPeople } from '../components/BlockedPeople';
import { ProfileForm } from '../components/ProfileForm';

export const meta = () => [{ title: 'Profile — Buy N Build' }];

export function AccountProfilePage() {
  return (
    <>
      <ProfileForm />
      <BlockedPeople />
    </>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountProfilePage;
