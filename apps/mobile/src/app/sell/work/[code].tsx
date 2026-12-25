import { useLocalSearchParams } from 'expo-router';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { WorkList } from '@/features/trades/WorkList';

/** `/sell/work/{code}`: the finished jobs on your business's page. */
export default function Work() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  return (
    <OwnedBusiness code={code} title="Photos of your work">
      {(business) => <WorkList business={business} />}
    </OwnedBusiness>
  );
}
