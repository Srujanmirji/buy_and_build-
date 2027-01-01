import { useOrderingSetting } from '../api/ordering.api';
import { MATERIALS_ORDERING } from '../lib/materials-ordering';
import { useSession } from '../stores/session.store';

/** Whether every buyer can order materials. False until the server says so. */
export function useIsOrderingOpen(): boolean {
  const setting = useOrderingSetting();
  return MATERIALS_ORDERING || setting === true;
}

/**
 * Whether this viewer gets the checkout.
 *
 * Everyone, once ordering is on. Before then, admins only: the first real
 * Cashfree payment is made on the live site before launch, and the server
 * lets only admins place or pay for orders while ordering is closed. This is
 * only what the page shows; the server decides.
 */
export function useMaterialsOrdering(): boolean {
  const isOpen = useIsOrderingOpen();
  const session = useSession();
  return isOpen || session?.role === 'admin';
}

/** False while the setting is still loading, so /checkout does not show one page and then the other. */
export function useIsOrderingKnown(): boolean {
  const setting = useOrderingSetting();
  return MATERIALS_ORDERING || setting !== null;
}
