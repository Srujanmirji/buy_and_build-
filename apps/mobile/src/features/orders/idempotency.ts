import type { PlaceOrderRequest } from '@buybuild/contracts/types';

/**
 * Names one checkout attempt, so a retry after a dropped connection gets the
 * order already placed back instead of creating a second one.
 *
 * Not cryptographic: Hermes has no `crypto`, and a key only has to be unique
 * among one account's own orders, because the server scopes keys per user.
 * If keys ever become guessable-sensitive, switch to `expo-crypto` (a new
 * dependency, so ask first).
 *
 * The time prefix keeps keys from different app sessions apart; the random
 * tail keeps two attempts in the same millisecond apart. Both use only the
 * characters the server accepts (orders.routes.ts: 8–64 of A-Z a-z 0-9 - _).
 */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const RANDOM_LENGTH = 20;

export function newIdempotencyKey(): string {
  let tail = '';
  for (let i = 0; i < RANDOM_LENGTH; i += 1) {
    tail += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return `${Date.now().toString(36)}-${tail}`;
}

/**
 * The key for this exact request, made the first time it is seen.
 *
 * Keyed on the whole request, not the basket alone: the server returns the
 * stored order for a key it has already seen, whatever else is sent with it,
 * so a changed address or slot must get a new key or it gets the old order.
 */
export function keyForAttempt(
  known: Map<string, string>,
  payload: string,
  make: () => string = newIdempotencyKey,
): string {
  const existing = known.get(payload);
  if (existing !== undefined) return existing;
  const key = make();
  known.set(payload, key);
  return key;
}

export interface CheckoutForm {
  fullName: string;
  phone: string;
  pincode: string;
  address: string;
  slot: string;
}

/**
 * What the checkout form starts from.
 *
 * After an attempt that may have gone through, exactly what was sent: leaving
 * checkout empties the form, and a request retyped a comma differently gets a
 * new key, so a second order. Otherwise the account's name and number.
 */
export function checkoutDefaults(
  last: PlaceOrderRequest | null,
  user: { fullName?: string | null; phone: string } | null,
  firstSlot: string,
): CheckoutForm {
  if (last !== null) {
    return {
      fullName: last.deliveryName,
      phone: last.deliveryPhone,
      pincode: last.deliveryPincode,
      address: last.deliveryAddress,
      slot: last.deliverySlot,
    };
  }
  return {
    fullName: user?.fullName ?? '',
    phone: user?.phone.replace(/^\+91/, '') ?? '',
    pincode: '',
    address: '',
    slot: firstSlot,
  };
}
