import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Constants from 'expo-constants';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/lib/sessionContext';
import { verifyAppleMembership, verifyPlayMembership } from './membership.client';
import { usePremium } from './useMembership';
import {
  plansOnSale,
  settlePurchase,
  type HeldPurchase,
  type PremiumPlan,
  type ProductIds,
  type SettleDeps,
} from './purchaseFlow';
import {
  STORE_PLATFORM,
  connectStore,
  disconnectStore,
  heldPurchases,
  loadOffers,
  manageSubscription,
  onStoreEvent,
  restoreHeldPurchases,
  startPurchase,
  type StoreOffer,
} from './store';

/**
 * The store product behind each plan. Public by nature (they are shown in the
 * store listing); unset means this build cannot sell, and nothing starts.
 */
const PRODUCT_IDS: ProductIds = {
  viewer: process.env.EXPO_PUBLIC_IAP_PRODUCT_VIEWER ?? '',
  owner: process.env.EXPO_PUBLIC_IAP_PRODUCT_OWNER ?? '',
};
const ANDROID_PACKAGE = Constants.expoConfig?.android?.package ?? '';

type Busy = 'idle' | 'buying' | 'verifying' | 'restoring';

export interface PremiumPurchase {
  /** The store is connected and Premium is on sale. Nothing else here works before this. */
  isReady: boolean;
  busy: Busy;
  /** In words for a person: a refusal, a failure, or "waiting for approval". Null when there is nothing to say. */
  message: string | null;
  /** The store's price for a plan, once the store has answered. */
  offerFor: (plan: PremiumPlan) => StoreOffer | undefined;
  /** Plans on sale that this build has a store product for. */
  plans: PremiumPlan[];
  buy: (plan: PremiumPlan) => Promise<void>;
  restore: () => Promise<void>;
  manage: (plan: PremiumPlan) => Promise<void>;
}

const NOT_READY: PremiumPurchase = {
  isReady: false,
  busy: 'idle',
  message: null,
  offerFor: () => undefined,
  plans: [],
  buy: async () => undefined,
  restore: async () => undefined,
  manage: async () => undefined,
};

const Context = createContext<PremiumPurchase>(NOT_READY);

export function usePremiumPurchase(): PremiumPurchase {
  return useContext(Context);
}

/**
 * Connects to the store only while someone is signed in and Premium is on
 * sale, so a build with charging off never touches StoreKit or Play Billing.
 * It also settles purchases the store still holds (a purchase whose check
 * failed, or was made on another launch), then refreshes the membership.
 */
export function PremiumPurchaseProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const premium = usePremium();
  const userId = user?.id ?? null;

  const plans = useMemo(
    () =>
      plansOnSale({
        isPurchasable: premium.data?.isPurchasable === true,
        isOwnerPurchasable: premium.data?.isOwnerPurchasable === true,
      }).filter((plan) => PRODUCT_IDS[plan] !== ''),
    [premium.data],
  );
  const isActive = userId !== null && plans.length > 0;

  const [isConnected, setIsConnected] = useState(false);
  const [busy, setBusy] = useState<Busy>('idle');
  const [message, setMessage] = useState<string | null>(null);
  // A refused purchase is offered again by iOS at every launch: say it once.
  const reported = useRef(new Set<string>());

  const deps = useMemo<SettleDeps>(
    () => ({
      productIds: PRODUCT_IDS,
      verify: ({ plan, purchaseId }) =>
        STORE_PLATFORM === 'ios'
          ? verifyAppleMembership(plan, purchaseId)
          : verifyPlayMembership(plan, purchaseId),
    }),
    [],
  );

  const settle = useCallback(
    async (purchase: HeldPurchase): Promise<boolean> => {
      setBusy((current) => (current === 'restoring' ? current : 'verifying'));
      const result = await settlePurchase(deps, purchase);
      if (result.kind === 'verified') {
        setMessage(null);
        await queryClient.invalidateQueries({ queryKey: ['membership'] });
        await queryClient.invalidateQueries({ queryKey: ['contact-reveals'] });
      } else if (result.kind === 'pending') {
        setMessage(
          'Your purchase is waiting for approval. Premium starts as soon as the store confirms it.',
        );
      } else if (result.kind === 'refused' || result.kind === 'failed') {
        const key = `${purchase.productId}:${purchase.purchaseId ?? ''}`;
        if (result.kind === 'failed' || !reported.current.has(key)) {
          reported.current.add(key);
          setMessage(result.message);
        }
      }
      return result.kind === 'verified';
    },
    [deps, queryClient],
  );

  useEffect(() => {
    if (!isActive) return;
    let isLive = true;
    let stop: () => void = () => undefined;

    void (async () => {
      try {
        await connectStore();
        if (!isLive) return;
        setIsConnected(true);
        stop = onStoreEvent((event) => {
          if (event.kind === 'purchase') {
            void settle(event.purchase).finally(() => setBusy('idle'));
          } else {
            setBusy('idle');
            if (event.kind === 'error') setMessage(event.message);
          }
        });
        for (const purchase of await heldPurchases()) await settle(purchase);
      } catch {
        if (isLive) setMessage('The store is not available right now.');
      } finally {
        if (isLive) setBusy('idle');
      }
    })();

    return () => {
      isLive = false;
      stop();
      setIsConnected(false);
      void disconnectStore();
    };
  }, [isActive, settle]);

  const productIds = plans.map((plan) => PRODUCT_IDS[plan]);
  const offers = useQuery({
    queryKey: ['store-offers', ...productIds],
    queryFn: () => loadOffers(productIds),
    enabled: isActive && isConnected,
  });

  const buy = useCallback(
    async (plan: PremiumPlan) => {
      const offer = offers.data?.find((candidate) => candidate.productId === PRODUCT_IDS[plan]);
      if (userId === null || !offer) return;
      setMessage(null);
      setBusy('buying');
      try {
        await startPurchase(offer, userId);
      } catch {
        setBusy('idle');
        setMessage('The store could not start this purchase.');
      }
    },
    [offers.data, userId],
  );

  const restore = useCallback(async () => {
    setMessage(null);
    setBusy('restoring');
    try {
      let restored = 0;
      for (const purchase of await restoreHeldPurchases())
        if (await settle(purchase)) restored += 1;
      if (restored === 0) setMessage('There is nothing to restore on this account.');
    } catch {
      setMessage('The store could not restore purchases right now.');
    } finally {
      setBusy('idle');
    }
  }, [settle]);

  const manage = useCallback(
    (plan: PremiumPlan) =>
      manageSubscription(PRODUCT_IDS[plan], ANDROID_PACKAGE).catch(() =>
        setMessage('Could not open the store settings.'),
      ),
    [],
  );

  const value = useMemo<PremiumPurchase>(
    () => ({
      isReady: isActive && isConnected,
      busy,
      message,
      offerFor: (plan) =>
        offers.data?.find((candidate) => candidate.productId === PRODUCT_IDS[plan]),
      plans,
      buy,
      restore,
      manage,
    }),
    [isActive, isConnected, busy, message, offers.data, plans, buy, restore, manage],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
