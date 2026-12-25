import { useLocalSearchParams } from 'expo-router';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { WorkForm } from '@/features/trades/WorkForm';

/** `/sell/add-job/{code}`: add one finished job, over the list of them. */
export default function AddJob() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  return (
    <OwnedBusiness code={code} title="Add a finished job">
      {(business) => <WorkForm business={business} />}
    </OwnedBusiness>
  );
}
