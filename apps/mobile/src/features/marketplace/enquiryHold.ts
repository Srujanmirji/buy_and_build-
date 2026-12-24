import type { EnquireTarget, EnquiryForm } from './enquiry.ts';

/**
 * What a guest had filled in when the sheet sent them to sign in, held in
 * memory until the page that asked is back in front. It holds what they typed
 * and nothing that sends it.
 */
export interface HeldEnquiry extends EnquiryForm {
  /** The page that asked: two pages can offer the same product. */
  place: string;
  target: EnquireTarget;
  /** The session's count when it was held, so a sign-out since then discards it. */
  signOutCount: number;
}

let held: HeldEnquiry | null = null;

export function holdEnquiry(enquiry: HeldEnquiry): void {
  held = enquiry;
}

/**
 * What was held, for a tap on `target`: only when it is the same product and
 * seller, or one product's quantity and ticks would fill in another's enquiry.
 */
export function heldFormFor(found: HeldEnquiry | null, target: EnquireTarget): EnquiryForm | undefined {
  if (found === null) return undefined;
  const isSame = found.target.product?.skuCode === target.product?.skuCode && found.target.seller?.id === target.seller?.id;
  if (!isSame) return undefined;
  const { chosen, quantityText, message } = found;
  // A seller chosen by this tap outranks the ticks held from before.
  return { chosen: target.preselect ? null : chosen, quantityText, message };
}

/** Hands it back once, and only to the page that asked. */
export function takeEnquiry(place: string, signOutCount: number): HeldEnquiry | null {
  if (held?.place !== place) return null;
  const found = held;
  held = null;
  return found.signOutCount === signOutCount ? found : null;
}
