import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Sku } from '@buybuild/contracts/types';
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
  clear: () => void;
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

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(
    () => ({
      lines,
      // Distinct products, not total quantity: a badge reading 40 because
      // somebody ordered 40 bags of cement tells them nothing.
      count: lines.length,
      add,
      setLineQuantity,
      remove,
      clear,
    }),
    [lines, add, setLineQuantity, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const value = useContext(CartContext);

  if (!value) throw new Error('useCart must be used inside a CartProvider');
  return value;
}
