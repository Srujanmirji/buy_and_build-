import { useLocalSearchParams } from 'expo-router';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { VerifyPage } from '@/features/trades/VerifyPage';

/** `/sell/verification/{code}`: send the evidence behind the Verified badge. */
export default function Verification() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const block = useAccountBlock();
  if (block) return <BlockedPage block={block} leading="back" />;
  return (
    <OwnedBusiness code={code} title="Get your papers checked">
      {(business) => <VerifyPage business={business} />}
    </OwnedBusiness>
  );
}
