/**
 * What this tab's checkout has sent, so a reload can't turn a retry into a
 * second order.
 *
 * Each seller's order gets one idempotency key for the whole checkout, saved
 * here before the request goes. A retry after a dropped connection, even
 * after a reload, sends the same key: the server answers with the order if
 * the first request reached it, or places it once if not.
 *
 * Session storage, so it ends with the tab, and only keys, items and order
 * codes: never the delivery name, phone or address (docs/engineering/SECURITY.md).
 * Those are read back from the server's copy of an order when needed.
 */

export const CHECKOUT_ATTEMPT_KEY = 'buybuild_checkout_attempt_v1';

/** Long enough for a retry, well short of the server cancelling an unpaid order. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface AttemptItem {
  offerId: string;
  quantity: number;
}

/** A seller's order sent and not yet answered (or answered with a dropped connection). */
export interface PendingAttempt {
  key: string;
  /** The seller's business name, to say whose order is held. Not personal data. */
  sellerName: string;
  /** What was sent, in words ("UltraTech Cement × 5"), to say what to put back. */
  label: string;
  items: AttemptItem[];
}

export interface PlacedSoFar {
  orderCode: string;
  sellerName: string;
}

export interface CheckoutAttempt {
  /** Whose: another person on the same browser starts afresh. Empty when signed out. */
  userId: string;
  savedAt: number;
  /** By seller key. */
  pending: Record<string, PendingAttempt>;
  placed: PlacedSoFar[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isItem = (value: unknown): value is AttemptItem =>
  isRecord(value) && typeof value.offerId === 'string' && Number.isInteger(value.quantity);

const isPending = (value: unknown): value is PendingAttempt =>
  isRecord(value) &&
  typeof value.key === 'string' &&
  typeof value.sellerName === 'string' &&
  typeof value.label === 'string' &&
  Array.isArray(value.items) &&
  value.items.every(isItem);

const isPlaced = (value: unknown): value is PlacedSoFar =>
  isRecord(value) && typeof value.orderCode === 'string' && typeof value.sellerName === 'string';

/** Storage can be edited by hand: anything not exactly this shape is ignored. */
function parse(raw: string | null): CheckoutAttempt | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !isRecord(value) ||
    typeof value.userId !== 'string' ||
    typeof value.savedAt !== 'number' ||
    !isRecord(value.pending) ||
    !Object.values(value.pending).every(isPending) ||
    !Array.isArray(value.placed) ||
    !value.placed.every(isPlaced)
  ) {
    return null;
  }
  return {
    userId: value.userId,
    savedAt: value.savedAt,
    pending: value.pending as Record<string, PendingAttempt>,
    placed: value.placed,
  };
}

export function loadCheckoutAttempt(userId: string, now = Date.now()): CheckoutAttempt {
  const empty: CheckoutAttempt = { userId, savedAt: now, pending: {}, placed: [] };
  let stored: CheckoutAttempt | null;
  try {
    stored = parse(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY));
  } catch {
    return empty;
  }
  if (stored === null) return empty;
  if (now - stored.savedAt > MAX_AGE_MS) {
    clearCheckoutAttempt();
    return empty;
  }
  // Someone else's, or a visit while the session has expired: not theirs to
  // see, but left in place, so its owner signing back in still finds the keys.
  if (stored.userId !== userId) return empty;
  return stored;
}

export function saveCheckoutAttempt(attempt: CheckoutAttempt): void {
  try {
    sessionStorage.setItem(CHECKOUT_ATTEMPT_KEY, JSON.stringify(attempt));
  } catch {
    // Storage full or blocked: the keys still work for this page, as before.
  }
}

export function clearCheckoutAttempt(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_ATTEMPT_KEY);
  } catch {
    // Nothing to do.
  }
}
