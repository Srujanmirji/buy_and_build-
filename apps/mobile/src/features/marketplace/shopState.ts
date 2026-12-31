import type { SellerStorePage } from '@buybuild/contracts/types';

/**
 * Which of a shop page's answers this is. "Does not serve your pincode" and
 * "no such shop" are told apart by the server's error code; a shop that serves
 * it and lists nothing is a page with a total of zero.
 */
export type ShopState =
  | { kind: 'no-pincode' }
  | { kind: 'loading' }
  | { kind: 'not-here' }
  | { kind: 'no-such-shop' }
  | { kind: 'error'; error: Error }
  | { kind: 'nothing-listed' | 'ready'; seller: SellerStorePage['seller']; total: number };

export function shopState(
  pincode: string | null,
  { data, error }: { data: SellerStorePage | undefined; error: Error | null },
): ShopState {
  if (pincode === null) return { kind: 'no-pincode' };

  // These two are answers, so they outrank a page already loaded: its goods can no longer reach the buyer.
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'SELLER_NOT_HERE') return { kind: 'not-here' };
  if (code === 'SELLER_NOT_FOUND') return { kind: 'no-such-shop' };

  if (!data) return error ? { kind: 'error', error } : { kind: 'loading' };
  return { kind: data.total === 0 ? 'nothing-listed' : 'ready', seller: data.seller, total: data.total };
}

/** The category in the page's address, when this shop has it; null shows everything. */
export function shopCategory(
  value: string | string[] | undefined,
  listed: SellerStorePage['seller']['categories'],
): string | null {
  return listed.find(({ slug }) => slug === value)?.slug ?? null;
}

export function shopNotice(kind: 'not-here' | 'no-such-shop', pincode: string): { title: string; message: string } {
  if (kind === 'not-here') {
    return {
      title: `This shop doesn’t serve ${pincode}`,
      message: 'It may be outside their area, or they are not selling right now. Try another pincode.',
    };
  }
  return { title: 'This shop isn’t here', message: 'The link may be wrong, or the shop may have closed.' };
}
