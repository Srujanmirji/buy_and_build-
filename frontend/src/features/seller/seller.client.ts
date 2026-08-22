import { problemFrom } from '../../lib/problem';
import { zSellerApplicationStatus } from '@buybuild/contracts/schemas';
import type { SellerApplicationStatus } from '@buybuild/contracts/types';
import type { SellerApplication } from './types';

/**
 * What actually leaves the browser.
 *
 * types.ts carries a standing warning on `account.password` and
 * `confirmPassword`: they are only safe while the seller draft is never
 * persisted, and they must be stripped before it ever is. This is that moment.
 * The server drops them too, but a password that is never sent cannot be
 * logged by a proxy, an access log or an error report on the way.
 *
 * `account` goes no further than this for the same reason — the name, phone
 * and email on it are already on the account doing the submitting.
 */
function withoutCredentials(application: SellerApplication) {
  const copy: Partial<SellerApplication> = { ...application };
  delete copy.account;

  return copy;
}

export async function submitSellerApplication(
  application: SellerApplication,
): Promise<SellerApplicationStatus> {
  const response = await fetch('/v1/seller/applications', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    // The server takes what it needs and drops the rest — uploaded documents
    // included, since there is nowhere to store a file.
    body: JSON.stringify(withoutCredentials(application)),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not submit your application.');

  const parsed = zSellerApplicationStatus.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Null when this account has never applied. */
export async function fetchMySellerApplication(): Promise<SellerApplicationStatus | null> {
  const response = await fetch('/v1/seller/applications/mine', { credentials: 'include' });
  if (!response.ok) return null;

  const json: unknown = await response.json();
  if (json === null) return null;

  const parsed = zSellerApplicationStatus.safeParse(json);
  return parsed.success ? parsed.data : null;
}
