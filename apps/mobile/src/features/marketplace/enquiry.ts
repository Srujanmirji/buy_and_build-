import type {
  MaterialEnquiryRequest,
  MaterialEnquiryResult,
  PriceRange,
} from '@buybuild/contracts/types';
import { priceSpan } from './productWords.ts';

/**
 * The rules of the enquiry form, apart from the screen so they can be tested
 * without a device. The same rules as the website's Enquire dialog, and the
 * limits are the API's own (MaterialEnquiryRequest in openapi.yaml).
 */
export const MAX_SELLERS = 5;
export const MAX_QUANTITY = 1_000_000;
export const MAX_MESSAGE = 500;

/**
 * Whether to offer an enquiry about a product: not where no seller near the
 * buyer has it. Without a pincode nobody knows yet, and the sheet asks for one.
 */
export function canEnquire(pincode: string | null, sellerCount: number): boolean {
  return pincode === null || sellerCount > 0;
}

/** "₹430 to ₹480 / bag incl. GST": every range has GST in it, and says so. */
export function rangeLabel(range: PriceRange, unit: string): string {
  return `${priceSpan(range)} / ${unit} incl. GST`;
}

/**
 * Who starts ticked: the sellers with it in stock, up to the limit. An
 * out-of-stock seller can still be asked, but nobody is asked by default
 * about something they can't supply.
 */
export function initialPick(sellers: readonly { id: string; inStock: boolean }[], preselect?: string): string[] {
  // A seller the buyer chose on the product page: only them.
  if (preselect && sellers.some((seller) => seller.id === preselect)) return [preselect];
  return sellers
    .filter((seller) => seller.inStock)
    .slice(0, MAX_SELLERS)
    .map((seller) => seller.id);
}

/** Ticks or unticks one seller; a sixth stays unticked. */
export function togglePick(picked: readonly string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((each) => each !== id);
  return picked.length >= MAX_SELLERS ? [...picked] : [...picked, id];
}

export type QuantityResult =
  { ok: true; quantity: number | undefined } | { ok: false; error: string };

/** Optional; when given, a whole number the API accepts. */
export function parseQuantity(text: string): QuantityResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, quantity: undefined };
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'Enter the quantity as a whole number.' };

  const quantity = Number(trimmed);
  if (quantity < 1 || quantity > MAX_QUANTITY) {
    return { ok: false, error: 'Enter a quantity between 1 and 10,00,000.' };
  }
  return { ok: true, quantity };
}

/** What an enquiry is about: a product, one seller, or one product from one seller. */
export interface EnquireTarget {
  /** A product: the buyer picks among the sellers near them who sell it. */
  product?: { skuCode: string; name: string; unit: string; gstRateBp: number; category?: string; imageUrl?: string | null };
  /** With a product: one seller the buyer chose on its page, ticked alone to start with. */
  preselect?: string;
  /** A seller: a general enquiry to that one shop, or about one of its products. */
  seller?: { id: string; businessName: string };
}

/** What the buyer has ticked and typed. `chosen` is null until they touch a tick. */
export interface EnquiryForm {
  chosen: string[] | null;
  quantityText: string;
  message: string;
}

export interface EnquiryDraft {
  pincode: string | null;
  sellerIds: readonly string[];
  skuCode?: string;
  quantityText: string;
  message: string;
}

export type BuiltEnquiry =
  { ok: true; request: MaterialEnquiryRequest } | { ok: false; error: string };

/** The request to send, or the one sentence that says what to fix first. */
export function buildEnquiry(draft: EnquiryDraft): BuiltEnquiry {
  if (draft.pincode === null || !/^[1-9][0-9]{5}$/.test(draft.pincode)) {
    return {
      ok: false,
      error: 'Set your pincode on the Materials home first, so we know which shops serve it.',
    };
  }
  if (draft.sellerIds.length === 0) return { ok: false, error: 'Pick at least one shop.' };

  const quantity = parseQuantity(draft.quantityText);
  if (!quantity.ok) return quantity;

  const message = draft.message.trim();
  if (message.length > MAX_MESSAGE) {
    return { ok: false, error: `Keep the note under ${MAX_MESSAGE} characters.` };
  }

  return {
    ok: true,
    request: {
      pincode: draft.pincode,
      sellerIds: [...draft.sellerIds],
      ...(draft.skuCode ? { skuCode: draft.skuCode } : {}),
      ...(quantity.quantity !== undefined ? { quantity: quantity.quantity } : {}),
      ...(message ? { message } : {}),
    },
  };
}

/** "A", "A and B", "A, B and C". */
export function joined(all: readonly string[]): string {
  if (all.length <= 1) return all.join('');
  return `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
}

const names = (sellers: readonly { businessName: string }[]) => joined(sellers.map((seller) => seller.businessName));

/** What the buyer is told after sending: who will call, and who already had it. */
export function enquiryOutcome({ sentTo, alreadySent }: MaterialEnquiryResult): { title: string; message: string } {
  const count = sentTo.length;
  const already =
    alreadySent.length > 0
      ? `You’d already asked ${names(alreadySent)} about this, so it wasn’t sent again.`
      : '';
  if (count === 0) return { title: 'Already sent', message: already };

  const sent = `Sent to ${names(sentTo)}. They will use the number on your account.`;
  return {
    title: `${count} ${count === 1 ? 'shop' : 'shops'} will call you`,
    message: already ? `${sent} ${already}` : sent,
  };
}

export type EnquiryStep =
  { kind: 'sign-in' } | { kind: 'fix'; error: string } | { kind: 'send'; request: MaterialEnquiryRequest };

/** What a tap on the sheet's button does. A guest is never sent for: they sign in, then tap again. */
export function enquiryStep(isSignedIn: boolean, draft: EnquiryDraft): EnquiryStep {
  if (!isSignedIn) return { kind: 'sign-in' };
  const built = buildEnquiry(draft);
  return built.ok ? { kind: 'send', request: built.request } : { kind: 'fix', error: built.error };
}

/** The ticks that still have a row: nobody the buyer cannot see is asked. */
export function keepPicked(chosen: readonly string[], sellers: readonly { id: string }[]): string[] {
  return chosen.filter((id) => sellers.some((seller) => seller.id === id));
}

/** The sign-in screen's address, carrying where to come back to (`safeNext` checks it on the way out). */
export function signInPath(returnTo: string): `/auth?next=${string}` {
  return `/auth?next=${encodeURIComponent(returnTo)}`;
}

/** Material search by its full address: the tab it is in, with the words, the category and the filters that were on screen. */
export function searchReturnPath(
  segments: readonly string[],
  { q, category, filters = {} }: { q: string; category: string | null; filters?: Record<string, string> },
): string {
  const query = Object.entries({ q, category: category ?? '', ...filters })
    .filter(([, value]) => value !== '')
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join('&');
  return `/${segments.join('/')}${query ? `?${query}` : ''}`;
}
