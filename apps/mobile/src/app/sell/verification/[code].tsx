import { useLocalSearchParams } from 'expo-router';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { VerifyPage } from '@/features/trades/VerifyPage';

/** `/sell/verification/{code}`: send the evidence behind the Verified badge. */
export default function Verification() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  return (
    <OwnedBusiness code={code} title="Get verified">
      {(business) => <VerifyPage business={business} />}
    </OwnedBusiness>
  );
}
