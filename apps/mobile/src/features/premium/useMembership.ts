import { useQuery } from '@tanstack/react-query';
import type { Membership } from '@buybuild/contracts/types';
import { fetchMembership, fetchPremium } from './membership.client';
import { PRODUCT_IDS } from './productIds';
import { onSaleHere, showsPremium, type PremiumPlan } from './purchaseFlow';

/** The public side of Premium: signed out too, so the price and the switch are known before sign-in. */
export function usePremium() {
  return useQuery({ queryKey: ['premium'], queryFn: fetchPremium });
}

/** This account's membership for a plan. Only asked for when somebody is signed in. */
export function useMembership(plan: PremiumPlan, userId: string | null) {
  return useQuery({
    queryKey: ['membership', plan, userId],
    queryFn: () => fetchMembership(plan),
    enabled: userId !== null,
  });
}

/** Paid up, or on hold or cancelled with something still to manage in the store. */
export function isHeld(membership: Membership | undefined): boolean {
  return membership !== undefined && membership.state !== 'none' && membership.state !== 'expired';
}

/** Whether to show the Premium row in Account and open its page, and why: see `showsPremium`. */
export function usePremiumAccess(userId: string | null) {
  const premium = usePremium();
  const viewer = useMembership('viewer', userId);
  const owner = useMembership('owner', userId);

  return {
    premium: premium.data,
    /** Not known yet: neither show nor turn anyone away. */
    isChecking: premium.isPending || (userId !== null && (viewer.isPending || owner.isPending)),
    /** A build that can sell could not ask: Premium's page offers Try again rather than turning a member away. */
    couldNotCheck:
      userId !== null &&
      (PRODUCT_IDS.viewer !== '' || PRODUCT_IDS.owner !== '') &&
      (premium.isError || viewer.isError || owner.isError),
    isVisible: showsPremium({
      isSignedIn: userId !== null,
      ...onSaleHere(premium.data, PRODUCT_IDS),
      holdsMembership: isHeld(viewer.data) || isHeld(owner.data),
    }),
  };
}
