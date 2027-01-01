import { usePremium } from '../api/premium.api';
import { useIsOrderingOpen } from './use-materials-ordering';

/**
 * Whether the help forms offer billing as a topic: only once something can be
 * paid for here, an order or a membership. Until then a question about money
 * goes under a general topic; the stored topic stays valid either way.
 */
export function useBillingTopic(): boolean {
  const premium = usePremium();
  const isOrdering = useIsOrderingOpen();
  return (
    isOrdering || premium?.isPurchasable === true || premium?.isOwnerPurchasable === true
  );
}
