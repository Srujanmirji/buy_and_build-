import { useLocalSearchParams } from 'expo-router';
import { InterestPage } from '@/features/trades/InterestPage';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';

/** `/sell/interest/{code}`: how many are interested in one of your businesses. */
export default function Interest() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  return (
    <OwnedBusiness code={code} title="Interest in your business">
      {(business) => <InterestPage business={business} />}
    </OwnedBusiness>
  );
}
