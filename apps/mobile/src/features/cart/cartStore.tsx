import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { PlaceOrderRequest, Sku } from '@buybuild/contracts/types';
import type { HeldAttempt } from '@/features/orders/checkoutAttempt';
import { useSession } from '@/lib/sessionContext';
import { addToCart, removeFromCart, setQuantity } from './cart';
import type { CartLine } from './cart';

/**
 * The cart, for the whole app.
 *
 * In memory only: it survives moving between screens, not closing the app.
 * Persisting it means another storage dependency, and the Keychain is for
 * secrets rather than shopping. Worth adding when somebody actually loses a
 * basket — an unfinished cart is not the thing people mourn.
 *
 * The rules live in `cart.ts` as plain functions, tested there. This holds the
 * state and nothing else.
 */
interface CartValue {
  lines: CartLine[];
  count: number;
  add: (sku: Sku) => void;
  setLineQuantity: (offerId: string, quantity: number, minOrderQty: number) => void;
  remove: (offerId: string) => void;
  /** Takes out one seller's lines once that seller's order is placed. */
  removeLines: (offerIds: readonly string[]) => void;
  clear: () => void;
  /**
   * The last request sent, for the checkout form to start from, so a buyer
   * who left and came back retries what was sent rather than one retyped from
   * memory. In memory only, and cleared on sign-out: it holds a name, phone
   * and address.
   */
  lastAttempt: () => PlaceOrderRequest | null;
  rememberRequest: (request: PlaceOrderRequest) => void;
  /**
   * Each seller's idempotency key for this checkout, kept until that seller's
   * order is placed, whatever is edited meanwhile: a retry after an unanswered
   * request must send the same key, or the server places a second order.
   * Read and written synchronously, as the place loop goes.
   */
  attempts: () => Record<string, HeldAttempt>;
  setAttempts: (next: Record<string, HeldAttempt>) => void;
  /**
   * Sellers whose order was sent and not answered: they hold checkout and
   * their lines in the cart. Held here, not on the checkout screen, so closing
   * checkout doesn't escape it.
   */
  heldSellers: string[];
  setHeldSellers: (sellerKeys: string[]) => void;
  /** Drops every held key, after the buyer is warned it could place a second order. */
  startOver: () => void;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);

  const add = useCallback((sku: Sku) => setLines((current) => addToCart(current, sku)), []);

  const setLineQuantity = useCallback(
    (offerId: string, quantity: number, minOrderQty: number) =>
      setLines((current) => setQuantity(current, offerId, quantity, minOrderQty)),
    [],
  );

  const remove = useCallback(
    (offerId: string) => setLines((current) => removeFromCart(current, offerId)),
    [],
  );

  const removeLines = useCallback(
    (offerIds: readonly string[]) =>
      setLines((current) => current.filter((line) => !offerIds.includes(line.offerId))),
    [],
  );

  const lastRequest = useRef<PlaceOrderRequest | null>(null);
  const lastAttempt = useCallback(() => lastRequest.current, []);
  const rememberRequest = useCallback((request: PlaceOrderRequest) => {
    lastRequest.current = request;
  }, []);

  const pending = useRef<Record<string, HeldAttempt>>({});
  const attempts = useCallback(() => pending.current, []);
  const setAttempts = useCallback((next: Record<string, HeldAttempt>) => {
    pending.current = next;
  }, []);
  const [heldSellers, setHeldSellers] = useState<string[]>([]);
  const startOver = useCallback(() => {
    pending.current = {};
    setHeldSellers([]);
  }, []);

  // An emptied cart has been ordered (or abandoned); its keys are done with.
  const clear = useCallback(() => {
    setLines([]);
    pending.current = {};
    setHeldSellers([]);
    lastRequest.current = null;
  }, []);

  /*
   * Nothing of one person's stays for the next: signing out (or deleting the
   * account, which signs out) empties the cart, the held keys and the last
   * request, which holds a name, phone and address. So does someone else
   * signing in. An expired session alone doesn't: signing back in as the
   * same person must find the same keys.
   */
  const { user, signOutCount } = useSession();
  const userId = user?.id ?? null;
  // Who the cart belongs to, and the sign-outs seen so far, adjusted during
  // render rather than in an effect, so nothing of the last person renders.
  const [seen, setSeen] = useState({ signOutCount, owner: userId });
  const [resets, setResets] = useState(0);
  const isSignedOut = seen.signOutCount !== signOutCount;
  const isSomeoneElse = userId !== null && seen.owner !== null && seen.owner !== userId;
  if (isSignedOut || isSomeoneElse || (userId !== null && seen.owner === null)) {
    setSeen({ signOutCount, owner: isSignedOut ? null : (userId ?? seen.owner) });
    if (isSignedOut || isSomeoneElse) {
      setLines([]);
      setHeldSellers([]);
      setResets((count) => count + 1);
    }
  }
  // The keys and the last request (a name, phone and address) go too, after
  // the render: nothing reads them in between, since placing keeps only the
  // signed-in account's keys and checkout reads the request when it opens.
  useEffect(() => {
    if (resets === 0) return;
    pending.current = {};
    lastRequest.current = null;
  }, [resets]);

  const value = useMemo(
    () => ({
      lines,
      // Distinct products, not total quantity: a badge reading 40 because
      // somebody ordered 40 bags of cement tells them nothing.
      count: lines.length,
      add,
      setLineQuantity,
      remove,
      removeLines,
      clear,
      lastAttempt,
      rememberRequest,
      attempts,
      setAttempts,
      heldSellers,
      setHeldSellers,
      startOver,
    }),
    [
      lines,
      add,
      setLineQuantity,
      remove,
      removeLines,
      clear,
      lastAttempt,
      rememberRequest,
      attempts,
      setAttempts,
      heldSellers,
      startOver,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const value = useContext(CartContext);

  if (!value) throw new Error('useCart must be used inside a CartProvider');
  return value;
}
