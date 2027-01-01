import { useIsToldOrderingClosed, useOrderingSetting } from '../api/ordering.api';
import { MATERIALS_ORDERING } from '../lib/materials-ordering';
import { effectiveSessionStaffRoles, useSession } from '../stores/session.store';

/** Whether every buyer can order materials. False until the server says so. */
export function useIsOrderingOpen(): boolean {
  const setting = useOrderingSetting();
  return MATERIALS_ORDERING || setting === true;
}

/**
 * Whether this viewer gets the checkout.
 *
 * Everyone, once ordering is on. Before then, head admins only: the first real
 * Cashfree payment is made on the live site before launch, and the server
 * lets only them place or pay for orders while ordering is closed. This is
 * only what the page shows; the server decides.
 */
export function useMaterialsOrdering(): boolean {
  const isOpen = useIsOrderingOpen();
  const session = useSession();
  return isOpen || effectiveSessionStaffRoles(session).includes('head_admin');
}

/**
 * Whether this viewer certainly can't pay for an order now. Not the opposite
 * of `useMaterialsOrdering`: when the setting can't be read, this stays false
 * and the server decides, so one failed request never stops a payment.
 */
export function useIsPaymentClosed(): boolean {
  const isClosed = useIsToldOrderingClosed();
  const canOrder = useMaterialsOrdering();
  return isClosed && !canOrder;
}

/** False while the setting is still loading, so /checkout does not show one page and then the other. */
export function useIsOrderingKnown(): boolean {
  const setting = useOrderingSetting();
  return MATERIALS_ORDERING || setting !== null;
}
