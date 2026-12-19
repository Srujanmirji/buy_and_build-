import type { SubscriptionStatus } from '../billing/billing.schema.js';
import { call, CashfreeError, toRupees, type CashfreeConfig } from './cashfree.js';

/**
 * Cashfree Subscriptions: the recurring side of the gateway in cashfree.ts.
 *
 * Cashfree charges a PERIODIC plan itself each month. What we do is open the
 * subscription, let the member authorise it in Cashfree's checkout, and then
 * learn how it stands — only ever by asking Cashfree (`getCashfreeSubscription`),
 * never from what the browser or a webhook body claims.
 *
 * Several details are not confirmed in Cashfree's docs and are listed in
 * docs/payments/CASHFREE.md ("Subscriptions", UNVERIFIED): amounts in rupees,
 * the API version, the manage path, whether an email is required. They are all
 * in this file, so a sandbox run that disagrees is a change in one place.
 */

export interface CashfreeSubscription {
  /** When the next charge is due: paid through here while the subscription is active. */
  nextChargeAt: Date | null;
  /** Opens the checkout. Empty when Cashfree did not send one (a lookup, a cancel). */
  sessionId: string;
  /** ACTIVE, INITIALIZED, BANK_APPROVAL_PENDING, ON_HOLD, CANCELLED and the rest. */
  status: string;
  subscriptionId: string;
}

/** A plan charging `amountPaise` once a month. Created if it is new; one already there is fine. */
export async function ensureCashfreePlan(
  config: CashfreeConfig,
  input: { amountPaise: number; planId: string },
): Promise<void> {
  const amount = toRupees(input.amountPaise);
  try {
    await call(config, '/plans', {
      body: JSON.stringify({
        plan_currency: 'INR',
        plan_id: input.planId,
        plan_interval_type: 'MONTH',
        plan_intervals: 1,
        plan_max_amount: amount,
        plan_name: 'Buy N Build membership',
        plan_recurring_amount: amount,
        plan_type: 'PERIODIC',
      }),
      method: 'POST',
    });
  } catch (error) {
    // The plan id carries its price, so the same id is always the same plan.
    if (error instanceof CashfreeError && error.status === 409) return;
    throw error;
  }
}

function toSubscription(body: unknown): CashfreeSubscription {
  const subscription = body as {
    next_schedule_date?: unknown;
    subscription_id?: unknown;
    subscription_session_id?: unknown;
    subscription_status?: unknown;
  } | null;
  if (
    typeof subscription?.subscription_id !== 'string' ||
    typeof subscription.subscription_status !== 'string'
  ) {
    throw new Error('Cashfree answered with a subscription it did not describe');
  }
  const next =
    typeof subscription.next_schedule_date === 'string'
      ? new Date(subscription.next_schedule_date)
      : null;
  return {
    nextChargeAt: next && !Number.isNaN(next.getTime()) ? next : null,
    sessionId:
      typeof subscription.subscription_session_id === 'string'
        ? subscription.subscription_session_id
        : '',
    status: subscription.subscription_status,
    subscriptionId: subscription.subscription_id,
  };
}

export async function createCashfreeSubscription(
  config: CashfreeConfig,
  input: {
    /** Ten digits. */
    customerPhone: string;
    /** After this an unauthorised subscription lapses. */
    expiresAt: Date;
    planId: string;
    returnUrl?: string;
    /** Ours, new for every attempt. */
    subscriptionId: string;
  },
): Promise<CashfreeSubscription> {
  return toSubscription(
    await call(config, '/subscriptions', {
      body: JSON.stringify({
        customer_details: { customer_phone: input.customerPhone },
        plan_details: { plan_id: input.planId },
        subscription_expiry_time: input.expiresAt.toISOString(),
        subscription_id: input.subscriptionId,
        ...(input.returnUrl ? { subscription_meta: { return_url: input.returnUrl } } : {}),
      }),
      method: 'POST',
    }),
  );
}

/** A subscription as Cashfree has it now: the only source of truth for its state. */
export async function getCashfreeSubscription(
  config: CashfreeConfig,
  subscriptionId: string,
): Promise<CashfreeSubscription> {
  return toSubscription(await call(config, `/subscriptions/${encodeURIComponent(subscriptionId)}`));
}

/** Stops future charges. Cashfree's answer carries the new status. */
export async function cancelCashfreeSubscription(
  config: CashfreeConfig,
  subscriptionId: string,
): Promise<CashfreeSubscription> {
  return toSubscription(
    await call(config, `/subscriptions/${encodeURIComponent(subscriptionId)}/manage`, {
      body: JSON.stringify({ action: 'CANCEL', subscription_id: subscriptionId }),
      method: 'POST',
    }),
  );
}

/**
 * Cashfree's status in our words. An unknown status is null, not "pending":
 * a state we have not read about must never grant or take away membership.
 */
export function toSubscriptionState(status: string): SubscriptionStatus | null {
  switch (status) {
    case 'ACTIVE':
      return 'active';
    case 'INITIALIZED':
    case 'BANK_APPROVAL_PENDING':
      return 'pending';
    case 'ON_HOLD':
    case 'PAUSED':
    case 'CUSTOMER_PAUSED':
    case 'CARD_EXPIRED':
      return 'on_hold';
    case 'CANCELLED':
    case 'CUSTOMER_CANCELLED':
      return 'cancelled';
    case 'COMPLETED':
    case 'EXPIRED':
    case 'LINK_EXPIRED':
      return 'expired';
    default:
      return null;
  }
}

/**
 * Which subscription a verified webhook is about, or null for any other event.
 *
 * Only the id is taken from the body. What the event says about the
 * subscription is not believed: the service asks Cashfree. That also makes the
 * exact payload shape, which differs between webhook versions, matter little.
 */
export function subscriptionIdIn(event: unknown): string | null {
  const body = event as {
    data?: { subscription_details?: { subscription_id?: unknown }; subscription_id?: unknown };
    type?: unknown;
  } | null;
  if (typeof body?.type !== 'string' || !body.type.startsWith('SUBSCRIPTION_')) return null;

  const id = body.data?.subscription_details?.subscription_id ?? body.data?.subscription_id;
  return typeof id === 'string' && id !== '' ? id : null;
}
