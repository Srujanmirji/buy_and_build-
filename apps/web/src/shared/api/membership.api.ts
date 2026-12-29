import { zMembership, zMembershipCheckout } from '@buybuild/contracts/schemas';
import type { Membership, MembershipCheckout, MembershipPlan } from '@buybuild/contracts/types';
import { problemError, UnreadableResponseError } from './problem';
import { apiFetch } from './api-origin';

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
  const response = await apiFetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);

  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined) throw new UnreadableResponseError();
  return parsed.data;
}

/** `refresh` makes the server ask Cashfree first: right after the checkout closes. */
export function fetchMembership(
  options: { refresh?: boolean; plan?: MembershipPlan } = {},
): Promise<Membership> {
  const query = new URLSearchParams();
  if (options.refresh) query.set('refresh', 'true');
  if (options.plan) query.set('plan', options.plan);
  const suffix = query.size > 0 ? `?${query.toString()}` : '';
  return send(`/v1/membership${suffix}`, {}, zMembership, 'Could not load your membership.');
}

export function startMembership(plan: MembershipPlan = 'viewer'): Promise<MembershipCheckout> {
  return send(
    `/v1/membership/subscribe?plan=${plan}`,
    { method: 'POST' },
    zMembershipCheckout,
    'Could not start your membership.',
  );
}

export function cancelMembership(plan: MembershipPlan = 'viewer'): Promise<Membership> {
  return send(
    `/v1/membership/cancel?plan=${plan}`,
    { method: 'POST' },
    zMembership,
    'Could not cancel your membership.',
  );
}
