import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { PlaceOrderRequest, Sku } from '@buybuild/contracts/types';
import { keyForAttempt } from '@/features/orders/idempotency';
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
   * The Idempotency-Key for this exact order request. Held here rather than
   * on the checkout screen so it survives leaving checkout and coming back:
   * a retry of the same request must reuse it, whatever happened in between.
   */
  checkoutKey: (request: PlaceOrderRequest) => string;
  /**
   * The last request a key was made for, until the cart is cleared. Checkout
   * starts its form from it, so a buyer who left and came back retries the
   * same request, and so the same key, rather than one retyped from memory.
   */
  lastAttempt: () => PlaceOrderRequest | null;
  /**
   * Forgets a placed order's key. Kept, the same items ordered again from the
   * same seller to the same address would send it, and the server would answer
   * with the order already placed instead of a new one.
   */
  forgetAttempt: (request: PlaceOrderRequest) => void;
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

  const attemptKeys = useRef(new Map<string, string>());
  const lastRequest = useRef<PlaceOrderRequest | null>(null);
  const checkoutKey = useCallback((request: PlaceOrderRequest) => {
    lastRequest.current = request;
    return keyForAttempt(attemptKeys.current, JSON.stringify(request));
  }, []);
  const lastAttempt = useCallback(() => lastRequest.current, []);
  const forgetAttempt = useCallback((request: PlaceOrderRequest) => {
    attemptKeys.current.delete(JSON.stringify(request));
  }, []);

  // An emptied cart has been ordered (or abandoned); its keys are done with.
  const clear = useCallback(() => {
    setLines([]);
    attemptKeys.current.clear();
    lastRequest.current = null;
  }, []);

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
      checkoutKey,
      lastAttempt,
      forgetAttempt,
    }),
    [
      lines,
      add,
      setLineQuantity,
      remove,
      removeLines,
      clear,
      checkoutKey,
      lastAttempt,
      forgetAttempt,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const value = useContext(CartContext);

  if (!value) throw new Error('useCart must be used inside a CartProvider');
  return value;
}
