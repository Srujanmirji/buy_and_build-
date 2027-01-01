import type { AdminSeller } from '@buybuild/contracts/types';

type Trading = Pick<AdminSeller, 'status' | 'commissionBp' | 'pincodeCount'>;

export const hasNoRate = (seller: Trading) => (seller.commissionBp ?? null) === null;

/** A rate is needed only while buyers can order; until then a shop is live without one. */
export const needsRate = (seller: Trading, isOrdering: boolean) => isOrdering && hasNoRate(seller);

/** The same rule as the server's `canSell`. */
export const isLive = (seller: Trading, isOrdering: boolean) =>
  seller.status === 'active' && seller.pincodeCount > 0 && !needsRate(seller, isOrdering);

/** Live today, and gone from every shelf the moment ordering opens. */
export const isHiddenByOpening = (seller: Trading) => isLive(seller, false) && !isLive(seller, true);
