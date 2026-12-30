import { Card } from '@buybuild/ui/Card';
import { AppearanceControl } from '../../../shared/components/AppearanceControl';
import { BlockedPeople } from '../components/BlockedPeople';
import { DeleteAccount } from '../components/DeleteAccount';
import { OtherDevices } from '../components/OtherDevices';
import { ProfileForm } from '../components/ProfileForm';

export const meta = () => [{ title: 'Profile — Buy N Build' }];

export function AccountProfilePage() {
  return (
    <div className="space-y-6">
      <ProfileForm />
      <Card>
        <AppearanceControl className="text-on-surface" />
      </Card>
      <BlockedPeople />
      <OtherDevices />
      <DeleteAccount />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountProfilePage;
