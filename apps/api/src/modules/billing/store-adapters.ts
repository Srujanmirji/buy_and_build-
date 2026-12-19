import {
  acknowledgePlaySubscription,
  getPlaySubscription,
  PlayError,
  readPlayConfig,
  toPlayState,
} from '../payments/google-play.js';
import {
  AppleError,
  getAppleSubscription,
  readAppleConfig,
  toAppleState,
} from '../payments/apple-iap.js';
import type { Plan, SubscriptionStatus } from './billing.schema.js';

/**
 * The two app stores behind one shape. Each answers the same question about a
 * purchase id (a Play purchase token, an Apple original transaction id): whose
 * is it, for which product, where does it stand. Billing never looks at a
 * store's own words, only at this.
 */
export type StoreGateway = 'play' | 'apple';

export interface StorePurchase {
  /** Whom the app said the purchase is for (the account id we asked it to set). */
  accountId: string | null;
  /** Nothing left to acknowledge to the store. */
  isAcknowledged: boolean;
  /** Paid through here. */
  periodEnd: Date | null;
  /** In paise; null when the store gave none or not in rupees. */
  pricePaise: number | null;
  /** Null when the purchase is not a subscription of this app. */
  productId: string | null;
  /** Null when the store's state is one we have not read about. */
  status: SubscriptionStatus | null;
}

/** The store has no such purchase, whatever the app says. */
export class UnknownPurchaseError extends Error {}

export interface StoreAdapter {
  acknowledge(productId: string, purchaseId: string): Promise<void>;
  /** What the member is told, in "… does not know this purchase". */
  label: string;
  lookup(purchaseId: string): Promise<StorePurchase>;
  productFor(plan: Plan): string;
}

/** The store's adapter, or null when it is not set up. Read afresh: the setup is in the environment. */
export function storeAdapter(gateway: StoreGateway): StoreAdapter | null {
  return gateway === 'play' ? playAdapter() : appleAdapter();
}

function playAdapter(): StoreAdapter | null {
  const config = readPlayConfig();
  if (!config) return null;
  return {
    acknowledge: (productId, purchaseId) =>
      acknowledgePlaySubscription(config, productId, purchaseId),
    label: 'Google Play',
    lookup: async (purchaseId) => {
      try {
        const live = await getPlaySubscription(config, purchaseId);
        return {
          accountId: live.accountId,
          isAcknowledged: live.isAcknowledged,
          periodEnd: live.expiresAt,
          pricePaise: live.pricePaise,
          productId: live.productId,
          status: toPlayState(live.state),
        };
      } catch (error) {
        if (error instanceof PlayError && [400, 404, 410].includes(error.status)) {
          throw new UnknownPurchaseError();
        }
        throw error;
      }
    },
    productFor: (plan) => config.products[plan],
  };
}

function appleAdapter(): StoreAdapter | null {
  const config = readAppleConfig();
  if (!config) return null;
  return {
    // Apple needs nothing sent back.
    acknowledge: async () => undefined,
    label: 'the App Store',
    lookup: async (purchaseId) => {
      try {
        const live = await getAppleSubscription(config, purchaseId);
        const isOurs =
          live.bundleId === config.bundleId && live.type === 'Auto-Renewable Subscription';
        return {
          accountId: live.accountToken,
          isAcknowledged: true,
          periodEnd: live.expiresAt,
          pricePaise: live.pricePaise,
          productId: isOurs ? live.productId : null,
          status: toAppleState(live.status, live.autoRenews),
        };
      } catch (error) {
        if (error instanceof AppleError && error.status === 404) throw new UnknownPurchaseError();
        throw error;
      }
    },
    productFor: (plan) => config.products[plan],
  };
}
