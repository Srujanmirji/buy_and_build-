import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useSession } from '../stores/session.store';
import { useIsOrderingKnown } from './use-materials-ordering';

/**
 * Whether the signed-in account already has orders, as a buyer or as a shop
 * depending on `ask`, which has to be the same function on every render.
 *
 * Closing ordering must not take away the way back to an order already paid
 * for. While ordering is open the links show anyway, so nothing is asked.
 */
export function useHasOrders(ask: () => Promise<boolean>, isOrdering: boolean, isWanted = true): boolean {
  const userId = useSession()?.user.id ?? null;
  const isKnown = useIsOrderingKnown();
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const isAsked = isWanted && isKnown && !isOrdering;
  const { pathname } = useLocation();
  /** Whose question has had an answer; a failed request is not one. */
  const answeredFor = useRef<string | null>(null);

  useEffect(() => {
    if (userId === null || !isAsked || answeredFor.current === userId) return;
    let isCurrent = true;
    ask()
      .then((hasOrders) => {
        if (!isCurrent) return;
        answeredFor.current = userId;
        setOwnerId(hasOrders ? userId : null);
      })
      .catch(() => {
        // No link, as for somebody with no orders; asked again on the next page.
      });
    return () => {
      isCurrent = false;
    };
  }, [ask, userId, isAsked, pathname]);

  return userId !== null && ownerId === userId;
}
