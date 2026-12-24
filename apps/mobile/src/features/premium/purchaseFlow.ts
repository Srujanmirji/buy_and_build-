import type { Membership } from '@buybuild/contracts/types';

/**
 * What the app does with a purchase the phone's store hands it.
 *
 * Kept free of the store library and of React, so the rules that protect a
 * paying member run under plain tests: the store only ever tells us "this
 * person bought something"; whether they are a member is the server's word
 * (it asks Apple or Google itself), and a purchase is never finished with the
 * store before the server has said yes, so one that did not reach us is
 * retried at the next launch instead of being lost.
 */
export type PremiumPlan = 'viewer' | 'owner';
export type StorePlatform = 'ios' | 'android';

/** One purchase as the store holds it, with the store's own way to finish it. */
export interface HeldPurchase {
  productId: string;
  /** iOS: the original transaction id. Android: the purchase token. Null if the store gave none. */
  purchaseId: string | null;
  /** Bought but not paid yet (Ask to Buy, a slow payment): nothing to check until the store says so. */
  isPending: boolean;
  /** Tells the store this purchase is delivered. */
  finish: () => Promise<void>;
}

export type ProductIds = Readonly<Record<PremiumPlan, string>>;

/** The plan a product id belongs to, or null for a product that is not ours. */
export function planForProduct(productIds: ProductIds, productId: string): PremiumPlan | null {
  if (productId === '') return null;
  if (productId === productIds.viewer) return 'viewer';
  if (productId === productIds.owner) return 'owner';
  return null;
}

export type Settled =
  | { kind: 'verified'; plan: PremiumPlan }
  /** Not one of our products, or the store gave no id to check: left alone. */
  | { kind: 'ignored' }
  /** Waiting on the store (a parent's approval, a slow payment). Nothing is checked or finished. */
  | { kind: 'pending' }
  /** The server said no, in words for a person. The store keeps the purchase. */
  | { kind: 'refused'; message: string }
  /** Could not reach the server. The purchase stays unfinished and is tried again. */
  | { kind: 'failed'; message: string };

export interface SettleDeps {
  productIds: ProductIds;
  /** POSTs to the server's verify route for this platform. */
  verify: (input: { plan: PremiumPlan; purchaseId: string }) => Promise<Membership>;
}

/** The server's own words for a refusal, as codes. */
const REFUSALS: Readonly<Record<string, string>> = {
  PURCHASE_ALREADY_USED:
    'This purchase belongs to a different Buy N Build account. Sign in with the account that bought it.',
  ALREADY_SUBSCRIBED: 'You already have a membership. This second purchase was not added.',
  INVALID_PURCHASE: 'We could not confirm this purchase with the store.',
  BILLING_UNAVAILABLE:
    'Membership is not on sale right now. Nothing was charged to your account here.',
};

/** A refusal the server gave on purpose, as opposed to a request that never got through. */
function refusalFor(error: unknown): string | null {
  const code =
    error instanceof Error && 'code' in error ? String((error as { code?: unknown }).code) : '';
  const status =
    error instanceof Error && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  if (code in REFUSALS && status >= 400 && status < 500) return REFUSALS[code] ?? null;
  return null;
}

/**
 * Checks one purchase with the server and, only if it says yes, finishes it
 * with the store. Safe to repeat: the server treats the same purchase twice as
 * one membership, and the store stops offering what is finished.
 */
export async function settlePurchase(deps: SettleDeps, held: HeldPurchase): Promise<Settled> {
  const plan = planForProduct(deps.productIds, held.productId);
  if (plan === null || held.purchaseId === null) return { kind: 'ignored' };
  if (held.isPending) return { kind: 'pending' };

  try {
    await deps.verify({ plan, purchaseId: held.purchaseId });
  } catch (error) {
    const refusal = refusalFor(error);
    if (refusal !== null) return { kind: 'refused', message: refusal };
    return {
      kind: 'failed',
      message:
        'We could not reach the server to confirm your purchase. Open the app again in a moment and it will be tried again.',
    };
  }

  try {
    await held.finish();
  } catch {
    // The membership is already granted, which is what matters. An unfinished
    // purchase is offered again and verified again, harmlessly.
  }
  return { kind: 'verified', plan };
}

export interface BuyerView {
  isSignedIn: boolean;
  isPurchasable: boolean;
  isOwnerPurchasable: boolean;
  /** The account already pays, or paid until a date still ahead. */
  holdsMembership: boolean;
}

/**
 * Whether the Account tab shows Premium at all. Off while charging is off, so
 * nothing about buying appears in a build that cannot sell; a person who
 * already pays keeps it, to see the state and manage it.
 */
export function showsPremium(view: BuyerView): boolean {
  return view.isSignedIn && (view.isPurchasable || view.isOwnerPurchasable || view.holdsMembership);
}

/** On sale in this build: the server is charging, and the build knows the store product to sell. */
export function onSaleHere(
  server: { isPurchasable?: boolean; isOwnerPurchasable?: boolean } | undefined,
  productIds: ProductIds,
): Pick<BuyerView, 'isPurchasable' | 'isOwnerPurchasable'> {
  return {
    isPurchasable: server?.isPurchasable === true && productIds.viewer !== '',
    isOwnerPurchasable: server?.isOwnerPurchasable === true && productIds.owner !== '',
  };
}

/** The plans this person can be offered right now. */
export function plansOnSale(
  view: Pick<BuyerView, 'isPurchasable' | 'isOwnerPurchasable'>,
): PremiumPlan[] {
  const plans: PremiumPlan[] = [];
  if (view.isPurchasable) plans.push('viewer');
  if (view.isOwnerPurchasable) plans.push('owner');
  return plans;
}
