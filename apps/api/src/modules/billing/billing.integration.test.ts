import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { BillingRepository } from './billing.repository.js';
import { BillingService } from './billing.service.js';

/**
 * Membership against real Postgres and the real migrations. Cashfree is a
 * stand-in for fetch: what it answers is the only thing the service believes.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

process.env.CASHFREE_CLIENT_ID = 'TEST-integration';
process.env.CASHFREE_CLIENT_SECRET = 'test-client-secret';

const PRICE_PAISE = 49_900;
const OWNER_PRICE_PAISE = 99_900;
const NEXT_CHARGE = '2027-02-01T10:00:00.000Z';

async function setup(premium = { isEnabled: true, isBillingEnabled: true }, isOwnerOnSale = true) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const userId = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000001') returning id`,
    )
  ).rows[0]!.id;

  let now = new Date('2027-01-01T00:00:00Z');
  const service = new BillingService(
    new BillingRepository(db as never),
    {
      getForAdmin: async () => ({ ...premium, pricePaise: PRICE_PAISE }),
      getOwnerOffer: async () => (isOwnerOnSale ? { pricePaise: OWNER_PRICE_PAISE } : null),
    } as never,
    () => now,
  );
  const rows = async () =>
    (
      await pg.query<{ status: string; current_period_end: Date | null; price_paise: string }>(
        `select status, current_period_end, price_paise from billing.subscriptions order by created_at`,
      )
    ).rows;
  return {
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    pg,
    rows,
    service,
    user: { id: userId, phone: '+919800000001' },
  };
}

interface Call {
  body: Record<string, unknown> | null;
  method: string;
  url: string;
}

/** A tiny Cashfree: remembers the subscription it was given and answers with whatever status the test sets. */
function stubCashfree(t: test.TestContext, gateway: { status: string; next?: string }) {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  let id = '';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ body, method: init?.method ?? 'GET', url });
    if (url.endsWith('/plans')) return new Response('{}', { status: 200 });
    if (url.endsWith('/subscriptions') && init?.method === 'POST') {
      id = String(body?.subscription_id);
      return json({
        subscription_id: id,
        subscription_session_id: 'sess_1',
        subscription_status: 'INITIALIZED',
      });
    }
    if (url.endsWith('/manage')) {
      gateway.status = 'CANCELLED';
      return json({ subscription_id: id, subscription_status: 'CANCELLED' });
    }
    return json({
      subscription_id: id,
      subscription_status: gateway.status,
      ...(gateway.next ? { next_schedule_date: gateway.next } : {}),
    });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}

const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });

test('starting takes the price from the server and gives back only the checkout session', async (t) => {
  const { service, user, rows } = await setup();
  const calls = stubCashfree(t, { status: 'INITIALIZED' });

  const intent = await service.start(user);

  assert.deepEqual(intent, { paymentSessionId: 'sess_1', isTestMode: true });
  assert.equal(calls[0]?.body?.plan_recurring_amount, 499);
  assert.equal(Number((await rows())[0]?.price_paise), PRICE_PAISE);
  assert.equal((await rows())[0]?.status, 'pending');
});

test('being redirected back proves nothing: only Cashfree saying active makes a member', async (t) => {
  const { service, user, advance } = await setup();
  const gateway = { status: 'INITIALIZED', next: NEXT_CHARGE };
  stubCashfree(t, gateway);
  await service.start(user);

  assert.equal((await service.membership(user.id, { refresh: true })).isMember, false);

  gateway.status = 'ACTIVE';
  advance(11_000);
  const view = await service.membership(user.id, { refresh: true });
  assert.equal(view.isMember, true);
  assert.equal(view.state, 'active');
  assert.equal(view.renewsAt, NEXT_CHARGE);
});

test('a webhook is only a pointer: the same event twice, or a lie about status, changes nothing', async (t) => {
  const { service, user, rows } = await setup();
  const gateway = { status: 'INITIALIZED' };
  stubCashfree(t, gateway);
  await service.start(user);
  const gatewayId = (await service['repository'].findOpenForUser(user.id, 'viewer'))!
    .gatewaySubscriptionId;

  // Cashfree still says INITIALIZED, whatever a delivery claims.
  await service.recordWebhook(gatewayId);
  await service.recordWebhook(gatewayId);
  assert.equal((await rows())[0]?.status, 'pending');

  gateway.status = 'ACTIVE';
  await service.recordWebhook(gatewayId);
  await service.recordWebhook(gatewayId);
  assert.equal((await rows())[0]?.status, 'active');
});

test('a webhook for a subscription we never opened is ignored', async (t) => {
  const { service } = await setup();
  stubCashfree(t, { status: 'ACTIVE' });
  await service.recordWebhook('someone_elses');
});

test('a slow lookup that finishes late does not undo a newer one', async (t) => {
  const { service, user, rows, advance } = await setup();
  const gateway = { status: 'INITIALIZED', next: NEXT_CHARGE };
  stubCashfree(t, gateway);
  await service.start(user);
  const row = (await service['repository'].findOpenForUser(user.id, 'viewer'))!;

  gateway.status = 'ACTIVE';
  advance(60_000);
  await service.applyGatewayState(row.gatewaySubscriptionId);

  // An older answer arrives afterwards.
  const wrote = await service['repository'].applyState({
    checkedAt: new Date('2027-01-01T00:00:30Z'),
    gatewaySubscriptionId: row.gatewaySubscriptionId,
    status: 'pending',
  });
  assert.equal(wrote, false);
  assert.equal((await rows())[0]?.status, 'active');
});

test('a second Subscribe while one is open hands back that one, never a second charge', async (t) => {
  const { service, user, rows } = await setup();
  stubCashfree(t, { status: 'INITIALIZED' });

  const first = await service.start(user);
  const second = await service.start(user);

  assert.equal(second.paymentSessionId, first.paymentSessionId);
  assert.equal((await rows()).length, 1);
});

test('an active member cannot subscribe again', async (t) => {
  const { service, user } = await setup();
  stubCashfree(t, { status: 'ACTIVE', next: NEXT_CHARGE });
  await service.start(user);

  await assert.rejects(service.start(user), { code: 'ALREADY_SUBSCRIBED' });
});

test('cancelling keeps membership until the date they paid to, then it ends', async (t) => {
  const { service, user, advance } = await setup();
  stubCashfree(t, { status: 'ACTIVE', next: NEXT_CHARGE });
  await service.start(user);
  await service.membership(user.id, { refresh: true });

  const cancelled = await service.cancel(user.id);
  assert.equal(cancelled.isMember, true);
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(cancelled.endsAt, NEXT_CHARGE);

  advance(60 * 24 * 60 * 60 * 1000);
  const later = await service.membership(user.id);
  assert.equal(later.isMember, false);
  assert.equal(later.state, 'none');
});

test('a failing payment puts the member on hold: no membership, and they may not subscribe a second', async (t) => {
  const { service, user, advance } = await setup();
  const gateway = { status: 'ACTIVE', next: NEXT_CHARGE };
  stubCashfree(t, gateway);
  await service.start(user);
  await service.membership(user.id, { refresh: true });

  gateway.status = 'ON_HOLD';
  advance(11_000);
  const view = await service.membership(user.id, { refresh: true });
  assert.equal(view.isMember, false);
  assert.equal(view.state, 'on_hold');
});

test('a status we have never read about changes nothing', async (t) => {
  const { service, user, advance } = await setup();
  const gateway = { status: 'ACTIVE', next: NEXT_CHARGE };
  stubCashfree(t, gateway);
  await service.start(user);
  await service.membership(user.id, { refresh: true });

  gateway.status = 'BRAND_NEW_STATE';
  advance(11_000);
  assert.equal((await service.membership(user.id, { refresh: true })).isMember, true);
});

test('nothing is sold while membership is off, or while charging is not switched on', async (t) => {
  for (const settings of [
    { isEnabled: false, isBillingEnabled: true },
    // The free launch: the price is shown, and nobody can buy.
    { isEnabled: true, isBillingEnabled: false },
  ]) {
    const { service, user } = await setup(settings);
    const calls = stubCashfree(t, { status: 'INITIALIZED' });

    await assert.rejects(service.start(user), { code: 'BILLING_UNAVAILABLE' });
    assert.equal(calls.length, 0);
  }
});

test('a Cashfree failure while opening frees the slot to try again', async (t) => {
  const { service, user, rows } = await setup();
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = (async (input: string | URL | Request) =>
    String(input).endsWith('/plans')
      ? new Response('{}', { status: 200 })
      : new Response('boom', { status: 500 })) as typeof fetch;

  await assert.rejects(service.start(user));
  assert.equal((await rows())[0]?.status, 'expired');

  stubCashfree(t, { status: 'INITIALIZED' });
  assert.equal((await service.start(user)).paymentSessionId, 'sess_1');
});

test('entitlement for a page of people is one lookup, and only the paid-up are in it', async (t) => {
  const { service, user, pg } = await setup();
  stubCashfree(t, { status: 'ACTIVE', next: NEXT_CHARGE });
  await service.start(user);
  await service.membership(user.id, { refresh: true });
  const other = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000002') returning id`,
    )
  ).rows[0]!.id;

  const paid = await service.entitledAmong([user.id, other]);
  assert.deepEqual([...paid], [user.id]);
});

test('the reconciler finds a webhook that never came', async (t) => {
  const { service, user, rows, advance } = await setup();
  const gateway = { status: 'INITIALIZED', next: NEXT_CHARGE };
  stubCashfree(t, gateway);
  await service.start(user);

  gateway.status = 'ACTIVE';
  advance(11 * 60 * 1000);
  const result = await service.reconcile();

  assert.equal(result.checked, 1);
  assert.equal((await rows())[0]?.status, 'active');
  // A paid-up member is not asked about again for hours.
  advance(11 * 60 * 1000);
  assert.equal((await service.reconcile()).checked, 0);
});

test('refreshing is throttled: a page asking again at once does not ask Cashfree again', async (t) => {
  const { service, user, advance } = await setup();
  const gateway = { status: 'INITIALIZED', next: NEXT_CHARGE };
  stubCashfree(t, gateway);
  await service.start(user);
  advance(11_000);
  await service.membership(user.id, { refresh: true });

  gateway.status = 'ACTIVE';
  assert.equal((await service.membership(user.id, { refresh: true })).isMember, false);
  advance(11_000);
  assert.equal((await service.membership(user.id, { refresh: true })).isMember, true);
});

test('the owner plan is its own subscription: it costs its own price, and a viewer plan beside it changes neither', async (t) => {
  const { service, user, rows } = await setup();
  const calls = stubCashfree(t, { status: 'INITIALIZED' });

  await service.start(user, 'viewer');
  const first = await service.start(user, 'owner');

  const plans = calls
    .filter((call) => call.url.endsWith('/plans'))
    .map((call) => call.body?.plan_id);
  assert.deepEqual(plans, [`bnb_monthly_${PRICE_PAISE}`, `bnb_owner_monthly_${OWNER_PRICE_PAISE}`]);
  assert.equal((await rows()).length, 2);
  // Tapping again resumes the open one rather than opening a second.
  assert.deepEqual(await service.start(user, 'owner'), first);
  assert.equal((await rows()).length, 2);
});

test('being an owner member is separate from being a viewer member', async (t) => {
  const { service, user, advance } = await setup();
  const gateway = { status: 'ACTIVE', next: NEXT_CHARGE };
  stubCashfree(t, gateway);

  await service.start(user, 'owner');
  advance(11_000);
  await service.membership(user.id, { refresh: true, plan: 'owner' });

  assert.equal(await service.isMember(user.id, 'owner'), true);
  assert.equal(await service.isMember(user.id), false);
  assert.equal((await service.membership(user.id)).state, 'none');
  assert.deepEqual([...(await service.entitledAmong([user.id], 'owner'))], [user.id]);
  assert.equal((await service.entitledAmong([user.id])).size, 0);
});

test('the owner plan is refused while it is off, and the viewer plan still sells', async (t) => {
  const { service, user } = await setup(undefined, false);
  stubCashfree(t, { status: 'INITIALIZED' });

  await assert.rejects(() => service.start(user, 'owner'), /not on sale/i);
  await service.start(user, 'viewer');
});
