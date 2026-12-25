import { useLocalSearchParams } from 'expo-router';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { ReviewPage } from '@/features/trades/ReviewPage';

/** `/sell/review/{code}`: send a business our team paused back to them. */
export default function Review() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  return (
    <OwnedBusiness code={code} title="Send for review">
      {(business) => <ReviewPage business={business} />}
    </OwnedBusiness>
  );
}
