import { zMyInterest, zProviderInterestSummary } from '@buybuild/contracts/schemas';
import { problemError } from './problem';
import { apiFetch } from './api-origin';

async function getJson<T>(
  path: string,
  schema: { parse: (value: unknown) => T },
  fallback: string,
): Promise<T> {
  const response = await apiFetch(path, { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);
  return schema.parse(json);
}

/** The businesses the signed-in customer showed interest in. */
export const myInterests = () =>
  getJson('/v1/providers/me/interests', zMyInterest.array(), 'Could not load your interests.');

/** How many people are interested in one of the owner's businesses. Counts only. */
export const interestSummary = (listingCode: string) =>
  getJson(
    `/v1/providers/mine/${encodeURIComponent(listingCode)}/interests`,
    zProviderInterestSummary,
    'Could not load interest in your business.',
  );

/** "10 min ago", "3 h ago", "Yesterday", "4 Nov". */
export function timeAgo(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  if (hours < 48) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
