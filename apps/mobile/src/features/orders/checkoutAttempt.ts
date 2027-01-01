/**
 * What checkout has sent, so a dropped connection can't turn a retry into a
 * second order — the app's half of the website's fix (#262).
 *
 * Each seller's order gets one idempotency key for the whole checkout, kept
 * until that order is placed. The server answers a key it has seen with the
 * order it already placed, whatever the request says, so a retry after an
 * unanswered request gets that order back if it exists, and places it once if
 * not. Plain functions, so every rule is tested without a phone.
 */

export interface AttemptItem {
  offerId: string;
  quantity: number;
}

/** A seller's order sent and not yet answered. */
export interface HeldAttempt {
  key: string;
  /** Whose: the server scopes keys per account, so another account starts afresh. */
  userId: string;
  sellerName: string;
  /** What was sent, in words ("UltraTech Cement × 5"), to say what to put back. */
  label: string;
  items: AttemptItem[];
}

/** A retry got back an order from the first try that has since been cancelled. */
export class ReplayedCancelledError extends Error {}

/**
 * A held seller's cart no longer matches what was sent: nothing is sent, so
 * neither a second order nor a silently dropped item can follow.
 */
export class HeldCartChangedError extends Error {}

/**
 * No answer we can trust: the connection dropped (fetch rejects with a
 * TypeError), the server or a proxy failed, or the reply couldn't be read
 * (`parsedWith` answers that with status 0). The order may have been placed.
 * Read by shape: this file can't load the API client.
 */
export function isUnanswered(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (isOrderingClosed(error)) return false;
  if (!(error instanceof Error) || error.name !== 'ApiError') return false;
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' && (status === 0 || status >= 500);
}

/**
 * Online ordering was closed while the buyer was at checkout. A 503 like a
 * failed server, but an answer: this request placed nothing, and pressing
 * Place order again can't help.
 */
export function isOrderingClosed(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === 'ApiError' &&
    (error as { code?: unknown }).code === 'ORDERING_CLOSED'
  );
}

/**
 * Sellers in the order to send them, held ones first: a refusal stops the
 * rest, and a held seller's order may be placed already.
 */
export function heldFirst<T extends { sellerKey: string }>(
  sellers: readonly T[],
  pending: Readonly<Record<string, HeldAttempt>>,
): T[] {
  return [...sellers].sort(
    (a, b) => Number(b.sellerKey in pending) - Number(a.sellerKey in pending),
  );
}

/**
 * The pending keys after a seller failed. A key made in this press and
 * plainly refused held nothing back, so it goes; a replayed order since
 * cancelled has spent its key. Anything unanswered, or a held key refused on
 * a retry (a rate limit, an expired session), stays: that says nothing about
 * whether the first try placed it.
 */
export function pendingAfterFailure(
  pending: Readonly<Record<string, HeldAttempt>>,
  sellerKey: string,
  mintedFor: string | null,
  error: unknown,
): Record<string, HeldAttempt> {
  const isSpent =
    error instanceof ReplayedCancelledError || (sellerKey === mintedFor && !isUnanswered(error));
  if (!isSpent) return { ...pending };
  return Object.fromEntries(Object.entries(pending).filter(([key]) => key !== sellerKey));
}

export function sameItems(a: readonly AttemptItem[], b: readonly AttemptItem[]): boolean {
  const key = (items: readonly AttemptItem[]) =>
    items
      .map((item) => `${item.offerId}:${item.quantity}`)
      .sort()
      .join(',');
  return key(a) === key(b);
}

/**
 * Throws unless the cart still holds exactly what was sent for this seller.
 *
 * Compared with the cart itself, the held offers plus the seller's orderable
 * lines, not the orderable lines alone: an item that has since become
 * unavailable is still in the cart and still in the first try, and the key
 * must still be sent for it.
 */
export function checkHeld(
  held: HeldAttempt,
  orderableOffers: readonly string[],
  cart: readonly AttemptItem[],
): void {
  const offers = new Set([...held.items.map((item) => item.offerId), ...orderableOffers]);
  const inCart = cart.filter((item) => offers.has(item.offerId));
  if (inCart.length === 0) {
    throw new HeldCartChangedError(
      `We didn’t hear back about your order from ${held.sellerName}, and its items are no longer in your cart. Put them back (${held.label}) and press Place order to check it, or Start over.`,
    );
  }
  if (!sameItems(held.items, inCart)) {
    throw new HeldCartChangedError(
      `Your cart for ${held.sellerName} changed after a try we didn’t hear back about. To check that try safely, put it back as it was (${held.label}) and press Place order, or Start over.`,
    );
  }
}
