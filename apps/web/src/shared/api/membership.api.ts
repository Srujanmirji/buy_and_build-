import { zMembership, zMembershipCheckout } from '@buybuild/contracts/schemas';
import type { Membership, MembershipCheckout } from '@buybuild/contracts/types';
import { problemError, UnreadableResponseError } from './problem';

/**
 * Paid membership. Nothing here sends a price or says what was paid: the
 * server prices the subscription itself and learns whether it is paid from
 * Cashfree, so the browser can only ask to start, look, or cancel.
 */
async function send<T>(
  path: string,
  init: RequestInit,
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  fallback: string,
): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) throw new UnreadableResponseError();
  return parsed.data;
}

/** `refresh` makes the server ask Cashfree first: right after the checkout closes. */
export function fetchMembership(options: { refresh?: boolean } = {}): Promise<Membership> {
  return send(
    `/v1/membership${options.refresh ? '?refresh=true' : ''}`,
    {},
    zMembership,
    'Could not load your membership.',
  );
}

export function startMembership(): Promise<MembershipCheckout> {
  return send(
    '/v1/membership/subscribe',
    { method: 'POST' },
    zMembershipCheckout,
    'Could not start your membership.',
  );
}

export function cancelMembership(): Promise<Membership> {
  return send(
    '/v1/membership/cancel',
    { method: 'POST' },
    zMembership,
    'Could not cancel your membership.',
  );
}
