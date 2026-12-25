import { useLocalSearchParams } from 'expo-router';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { WorkForm } from '@/features/trades/WorkForm';

/** `/sell/add-job/{code}`: add one finished job, over the list of them. */
export default function AddJob() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const block = useAccountBlock();
  if (block) return <BlockedPage block={block} leading="close" />;
  return (
    <OwnedBusiness code={code} title="Add a finished job">
      {(business) => <WorkForm business={business} />}
    </OwnedBusiness>
  );
}
