import { MATERIALS_ORDERING } from '../lib/materials-ordering';
import { useSession } from '../stores/session.store';

/**
 * Whether this viewer gets the cart and checkout.
 *
 * Everyone, once ordering is on. Before then, admins only: the first real
 * Cashfree payment is made on the live site before launch, and the server
 * lets only admins place or pay for orders while ordering is closed. This is
 * only what the page shows; the server decides.
 */
export function useMaterialsOrdering(): boolean {
  const session = useSession();
  return MATERIALS_ORDERING || session?.role === 'admin';
}
