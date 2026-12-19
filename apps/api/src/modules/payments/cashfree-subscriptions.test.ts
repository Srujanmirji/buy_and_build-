import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import type { CashfreeConfig } from './cashfree.js';
import {
  cancelCashfreeSubscription,
  createCashfreeSubscription,
  ensureCashfreePlan,
  getCashfreeSubscription,
  subscriptionIdIn,
  toSubscriptionState,
} from './cashfree-subscriptions.js';

const CONFIG: CashfreeConfig = { clientId: 'id', clientSecret: 'secret', mode: 'sandbox' };
const realFetch = globalThis.fetch;

interface Seen {
  body: Record<string, unknown> | null;
  method: string;
  url: string;
}

/** Replaces fetch with a canned answer and records what was sent. */
function answer(status: number, body: unknown): Seen[] {
  const seen: Seen[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({
      body:
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null,
      method: init?.method ?? 'GET',
      url: String(url),
    });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return seen;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

test('opens a plan in rupees, charged monthly', async () => {
  const seen = answer(200, { plan_id: 'p' });
  await ensureCashfreePlan(CONFIG, { amountPaise: 49_900, planId: 'bnb_monthly_49900' });

  assert.equal(seen[0]?.url, 'https://sandbox.cashfree.com/pg/plans');
  assert.equal(seen[0]?.body?.plan_recurring_amount, 499);
  assert.equal(seen[0]?.body?.plan_max_amount, 499);
  assert.equal(seen[0]?.body?.plan_type, 'PERIODIC');
  assert.equal(seen[0]?.body?.plan_interval_type, 'MONTH');
  assert.equal(seen[0]?.body?.plan_intervals, 1);
});

test('a plan that already exists is fine: the id is derived from the price', async () => {
  answer(409, { code: 'plan_already_exists' });
  await ensureCashfreePlan(CONFIG, { amountPaise: 49_900, planId: 'bnb_monthly_49900' });
});

test('any other refusal of a plan is an error', async () => {
  answer(400, { message: 'bad' });
  await assert.rejects(ensureCashfreePlan(CONFIG, { amountPaise: 49_900, planId: 'x' }));
});

test('creates a subscription and returns the checkout session', async () => {
  const seen = answer(200, {
    subscription_id: 'sub_1',
    subscription_session_id: 'session_1',
    subscription_status: 'INITIALIZED',
  });
  const created = await createCashfreeSubscription(CONFIG, {
    customerPhone: '9800000001',
    expiresAt: new Date('2027-01-01T00:00:00Z'),
    planId: 'bnb_monthly_49900',
    returnUrl: 'https://buynbuild.example/premium',
    subscriptionId: 'sub_1',
  });

  assert.deepEqual(created, {
    nextChargeAt: null,
    sessionId: 'session_1',
    status: 'INITIALIZED',
    subscriptionId: 'sub_1',
  });
  assert.equal(seen[0]?.body?.subscription_id, 'sub_1');
  assert.deepEqual(seen[0]?.body?.plan_details, { plan_id: 'bnb_monthly_49900' });
  assert.equal(seen[0]?.body?.subscription_expiry_time, '2027-01-01T00:00:00.000Z');
});

test('refuses an answer that does not describe a subscription', async () => {
  answer(200, { hello: 'world' });
  await assert.rejects(getCashfreeSubscription(CONFIG, 'sub_1'));
});

test('reads status and the next charge date from a lookup', async () => {
  answer(200, {
    subscription_id: 'sub_1',
    subscription_status: 'ACTIVE',
    subscription_session_id: 's',
    next_schedule_date: '2027-02-01T10:00:00Z',
  });
  const found = await getCashfreeSubscription(CONFIG, 'sub_1');

  assert.equal(found.status, 'ACTIVE');
  assert.equal(found.nextChargeAt?.toISOString(), '2027-02-01T10:00:00.000Z');
});

test('cancels through the manage call', async () => {
  const seen = answer(200, { subscription_id: 'sub_1', subscription_status: 'CANCELLED' });
  const cancelled = await cancelCashfreeSubscription(CONFIG, 'sub_1');

  assert.equal(seen[0]?.method, 'POST');
  assert.equal(seen[0]?.url, 'https://sandbox.cashfree.com/pg/subscriptions/sub_1/manage');
  assert.equal(seen[0]?.body?.action, 'CANCEL');
  assert.equal(cancelled.status, 'CANCELLED');
});

test('maps Cashfree statuses to ours, and never guesses an unknown one', () => {
  assert.equal(toSubscriptionState('ACTIVE'), 'active');
  assert.equal(toSubscriptionState('BANK_APPROVAL_PENDING'), 'pending');
  assert.equal(toSubscriptionState('INITIALIZED'), 'pending');
  assert.equal(toSubscriptionState('ON_HOLD'), 'on_hold');
  assert.equal(toSubscriptionState('CARD_EXPIRED'), 'on_hold');
  assert.equal(toSubscriptionState('CUSTOMER_PAUSED'), 'on_hold');
  assert.equal(toSubscriptionState('CUSTOMER_CANCELLED'), 'cancelled');
  assert.equal(toSubscriptionState('CANCELLED'), 'cancelled');
  assert.equal(toSubscriptionState('COMPLETED'), 'expired');
  assert.equal(toSubscriptionState('LINK_EXPIRED'), 'expired');
  assert.equal(toSubscriptionState('SOMETHING_NEW'), null);
});

test('finds the subscription id in the shapes Cashfree sends, only for subscription events', () => {
  assert.equal(
    subscriptionIdIn({
      type: 'SUBSCRIPTION_STATUS_CHANGED',
      data: { subscription_details: { subscription_id: 'a' } },
    }),
    'a',
  );
  assert.equal(
    subscriptionIdIn({ type: 'SUBSCRIPTION_PAYMENT_SUCCESS', data: { subscription_id: 'b' } }),
    'b',
  );
  assert.equal(
    subscriptionIdIn({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { subscription_id: 'c' } }),
    null,
  );
  assert.equal(subscriptionIdIn({ type: 'SUBSCRIPTION_AUTH_STATUS', data: {} }), null);
  assert.equal(subscriptionIdIn(null), null);
});
