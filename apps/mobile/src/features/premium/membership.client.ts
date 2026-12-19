import { zMembership, zPremium } from '@buybuild/contracts/schemas';
import type { Membership, Premium } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';
import type { PremiumPlan } from './purchaseFlow';

/** What anyone may see about Premium: whether it is on sale, and what a member gets. */
export function fetchPremium(): Promise<Premium> {
  return apiRequest('/v1/premium', parsedWith(zPremium), {
    anonymous: true,
    fallbackError: 'Could not load Premium.',
  });
}

/** This account's membership for a plan, as the server last confirmed it with the store. */
export function fetchMembership(plan: PremiumPlan): Promise<Membership> {
  return apiRequest(`/v1/membership?plan=${plan}`, parsedWith(zMembership), {
    fallbackError: 'Could not check your membership.',
  });
}

/** The iPhone bought from the App Store: the server asks Apple and believes nothing here. */
export function verifyAppleMembership(
  plan: PremiumPlan,
  originalTransactionId: string,
): Promise<Membership> {
  return apiRequest('/v1/membership/apple/verify', parsedWith(zMembership), {
    method: 'POST',
    body: { originalTransactionId, plan },
    fallbackError: 'Could not confirm your purchase.',
  });
}

/** The Android phone bought from Google Play: the server asks Google and believes nothing here. */
export function verifyPlayMembership(
  plan: PremiumPlan,
  purchaseToken: string,
): Promise<Membership> {
  return apiRequest('/v1/membership/play/verify', parsedWith(zMembership), {
    method: 'POST',
    body: { purchaseToken, plan },
    fallbackError: 'Could not confirm your purchase.',
  });
}
