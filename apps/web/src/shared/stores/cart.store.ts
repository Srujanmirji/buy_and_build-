import { useSyncExternalStore } from 'react';
import type { BuyableSKU, CartItem } from '../types/materials';

/**
 * The materials cart, shared across routes.
 *
 * It previously lived in `useState` inside MaterialsPage, which meant it was
 * destroyed the moment you navigated anywhere — so a checkout route could not
 * exist at all. Moving it here is what makes the cart survive the trip from
 * the catalogue to checkout.
 *
 * Follows the same shape as locationStore/sessionStore: plain functions,
 * localStorage, and an event so every component re-reads together.
 *
 * Money is integer paise throughout (AGENTS.md). Nothing here rounds or
 * divides — that happens once, at the display boundary, via formatINR.
 */

const STORAGE_KEY = 'buybuild_cart_v1';
const CART_CHANGED_EVENT = 'buybuild:cart-changed';

/** GST on construction materials. Most of this catalogue sits at 18%. */
export const GST_RATE = 0.18;

export function getCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    // Storage is user-writable, so treat it as untrusted rather than assuming
    // the shape survived intact.
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((i) => i?.sku?.id && Number.isFinite(i.quantity) && i.quantity > 0);
  } catch {
    return [];
  }
}

function write(items: CartItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage unavailable (private mode, quota). The event below still fires so
    // the UI reflects this session; nothing here is the system of record.
  }
  window.dispatchEvent(new Event(CART_CHANGED_EVENT));
}

/**
 * Adds to an existing line rather than duplicating the SKU.
 *
 * `BuyableSKU`, not `MaterialSKU`: most of the catalogue has no seller and no
 * price, and the type is what stops one of those reaching a basket — narrow
 * with `isBuyable` at the call site rather than checking here.
 */
export function addToCart(sku: BuyableSKU, quantity = sku.minOrderQty || 1): CartItem[] {
  const cart = getCart();
  // By offer, not by product. Two sellers list the same cement at different
  // prices; a basket holding both is two lines, not one line of double
  // quantity at whichever price arrived last.
  const existing = cart.find((i) => i.sku.offerId === sku.offerId);
  const next = existing
    ? cart.map((i) =>
        i.sku.offerId === sku.offerId ? { ...i, quantity: i.quantity + quantity } : i,
      )
    : [...cart, { sku, quantity }];
  write(next);
  return next;
}

/**
 * A line is found by its seller's offer. Callers hand over the line (or the
 * offer) itself rather than an id string: a product id is a string too, and
 * passing one here silently changed nothing, because several sellers' offers
 * share one product.
 */
type OfferRef = { offerId: string };

/** Setting a quantity at or below zero removes the line. */
export function setQuantity({ offerId }: OfferRef, quantity: number): CartItem[] {
  const next =
    quantity <= 0
      ? getCart().filter((i) => i.sku.offerId !== offerId)
      : getCart().map((i) => (i.sku.offerId === offerId ? { ...i, quantity } : i));
  write(next);
  return next;
}

export function removeFromCart({ offerId }: OfferRef): CartItem[] {
  const next = getCart().filter((i) => i.sku.offerId !== offerId);
  write(next);
  return next;
}

export function clearCart(): void {
  write([]);
}

export interface CartTotals {
  itemCount: number;
  subtotalPaise: number;
  gstPaise: number;
  deliveryPaise: number;
  totalPaise: number;
}

/**
 * Free delivery above ₹1,999 — this is the number the materials catalogue
 * already promises on its progress bar, so checkout must honour the same one.
 *
 * Both numbers are placeholders until the client confirms them, and delivery
 * will eventually vary by pincode rather than being flat. See docs/product/PRD.md.
 */
export const FREE_DELIVERY_THRESHOLD_PAISE = 199_900;
export const FLAT_DELIVERY_PAISE = 25_000;

export function getTotals(items: CartItem[] = getCart()): CartTotals {
  const subtotalPaise = items.reduce((sum, i) => sum + i.sku.pricePaise * i.quantity, 0);
  // Round once, on the tax line, so the total always equals the sum of its
  // displayed parts — a total that is a rupee off from its own breakdown is
  // the fastest way to lose a customer's trust at checkout.
  const gstPaise = Math.round(subtotalPaise * GST_RATE);
  const deliveryPaise =
    subtotalPaise === 0 || subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE ? 0 : FLAT_DELIVERY_PAISE;

  return {
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    subtotalPaise,
    gstPaise,
    deliveryPaise,
    totalPaise: subtotalPaise + gstPaise + deliveryPaise,
  };
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CART_CHANGED_EVENT, onChange);
  // `storage` fires when another tab changes the cart, so all tabs agree.
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CART_CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

// Cached so getSnapshot returns a stable reference between changes —
// useSyncExternalStore loops forever if handed a fresh array each call.
let cachedRaw: string | null = null;
let cachedCart: CartItem[] = [];

function getSnapshot(): CartItem[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedCart = getCart();
  }
  return cachedCart;
}

const EMPTY: CartItem[] = [];

/** Subscribe a component to the cart. */
export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
