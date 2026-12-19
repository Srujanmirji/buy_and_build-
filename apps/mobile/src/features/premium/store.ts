import {
  deepLinkToSubscriptions,
  endConnection,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  ErrorCode,
  type Purchase,
} from 'expo-iap';
import { Platform } from 'react-native';
import type { HeldPurchase, StorePlatform } from './purchaseFlow';

/**
 * The phone's store (the App Store with StoreKit 2, Google Play Billing),
 * behind one small shape. This is the only file that imports the purchase
 * library: nothing here decides who is a member, it only buys, lists and
 * finishes what the store holds.
 */
export const STORE_PLATFORM: StorePlatform = Platform.OS === 'ios' ? 'ios' : 'android';

/** What one product costs on this store, in the store's own words and currency. */
export interface StoreOffer {
  productId: string;
  /** Formatted by the store for this person's storefront. Never our own price. */
  displayPrice: string;
  /** Google Play only: which base plan and offer is being bought. */
  offerToken: string | null;
}

export type StoreEvent =
  | { kind: 'purchase'; purchase: HeldPurchase }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

function held(purchase: Purchase): HeldPurchase {
  return {
    productId: purchase.productId,
    // iOS: the original transaction id (stable across renewals). Android: the purchase token.
    purchaseId:
      'originalTransactionIdentifierIOS' in purchase
        ? (purchase.originalTransactionIdentifierIOS ?? null)
        : (purchase.purchaseToken ?? null),
    isPending: purchase.purchaseState === 'pending',
    finish: () => finishTransaction({ purchase, isConsumable: false }),
  };
}

export function connectStore(): Promise<boolean> {
  return initConnection();
}

export function disconnectStore(): Promise<boolean> {
  return endConnection();
}

/** The store's price for each product id. Products the store does not know are left out. */
export async function loadOffers(productIds: readonly string[]): Promise<StoreOffer[]> {
  const products = (await fetchProducts({ skus: [...productIds], type: 'subs' })) ?? [];
  return products.flatMap((product) => {
    if (product.type !== 'subs') return [];
    const offers = 'subscriptionOffers' in product ? product.subscriptionOffers : [];
    return [
      {
        productId: product.id,
        displayPrice: product.displayPrice,
        offerToken: offers?.[0]?.offerTokenAndroid ?? null,
      },
    ];
  });
}

/**
 * Opens the store's own purchase sheet. The result comes through
 * `onStoreEvent`, not from here. The account id goes in as the store's
 * account token so the server can tell whose purchase it is (the backend
 * refuses one that is not for the signed-in account).
 */
export async function startPurchase(offer: StoreOffer, accountId: string): Promise<void> {
  await requestPurchase({
    type: 'subs',
    request: {
      apple: { sku: offer.productId, appAccountToken: accountId },
      google: {
        skus: [offer.productId],
        obfuscatedAccountId: accountId,
        subscriptionOffers: offer.offerToken
          ? [{ sku: offer.productId, offerToken: offer.offerToken }]
          : null,
      },
    },
  });
}

/** Everything the store still holds for this person: unfinished purchases and active subscriptions. */
export async function heldPurchases(): Promise<HeldPurchase[]> {
  return (await getAvailablePurchases()).map(held);
}

/** Asks the store to refresh what it holds (App Review requires a Restore), then lists it. */
export async function restoreHeldPurchases(): Promise<HeldPurchase[]> {
  await restorePurchases();
  return heldPurchases();
}

/** Opens the store's own subscription settings. Cancelling is done there, never here. */
export function manageSubscription(productId: string, packageName: string): Promise<void> {
  return deepLinkToSubscriptions({ skuAndroid: productId, packageNameAndroid: packageName });
}

/** Listens for what the purchase sheet ends in. Returns the way to stop listening. */
export function onStoreEvent(listener: (event: StoreEvent) => void): () => void {
  const updated = purchaseUpdatedListener((purchase) =>
    listener({ kind: 'purchase', purchase: held(purchase) }),
  );
  const failed = purchaseErrorListener((error) =>
    listener(
      error.code === ErrorCode.UserCancelled
        ? { kind: 'cancelled' }
        : {
            kind: 'error',
            message:
              'The store could not complete this purchase. You were not charged unless the store says so.',
          },
    ),
  );
  return () => {
    updated.remove();
    failed.remove();
  };
}
