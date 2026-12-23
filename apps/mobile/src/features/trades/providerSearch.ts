import type { PublicProvider } from '@buybuild/contracts/types';

/** One screenful and a bit; the next page is a button press away. */
export const PROVIDER_PAGE_SIZE = 24;

export interface ProviderFilter {
  /** Null means every trade. */
  trade: PublicProvider['category'] | null;
  /** A district; null means all of India. */
  city: string | null;
}

/** `offset` is how many are already on screen. */
export function providerSearchPath({ trade, city }: ProviderFilter, offset = 0): string {
  const query = new URLSearchParams({ limit: String(PROVIDER_PAGE_SIZE), offset: String(offset) });
  if (trade !== null) query.set('category', trade);
  if (city !== null) query.set('city', city);
  return `/v1/providers/search?${query.toString()}`;
}

/** Whether asking about the pincode again may work: not once the server has said there is no such pincode. */
export function canRetryLookup(cause: Error | null): boolean {
  return cause !== null && (cause as { status?: unknown }).status !== 404;
}

/** Which district the directory is for, and whether that is known yet. */
export function searchArea({
  pincode,
  isAll,
  district,
  hasFailed,
}: {
  pincode: string | null;
  /** The person asked for every area. */
  isAll: boolean;
  district: string | undefined;
  /** The pincode could not be looked up: every area is better than none. */
  hasFailed: boolean;
}): { city: string | null; isReady: boolean } {
  if (pincode === null || isAll) return { city: null, isReady: true };
  return { city: district ?? null, isReady: district !== undefined || hasFailed };
}
