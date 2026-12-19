import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import pino from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { resetAppleApiToken } from '../payments/apple-iap.js';
import { createAppleWebhookRouter } from './apple-webhook.routes.js';
import { BillingRepository } from './billing.repository.js';
import { BillingService } from './billing.service.js';

/**
 * An App Store membership against real Postgres and the real migrations.
 * Apple is a stand-in for fetch: what it answers is the only thing believed.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const EXPIRY = Date.parse('2027-02-01T10:00:00Z');

function useAppleEnv(t: test.TestContext) {
  const saved = { ...process.env };
  Object.assign(process.env, {
    APPLE_IAP_BUNDLE_ID: 'app.buynbuild',
    APPLE_IAP_ISSUER_ID: 'issuer-1',
    APPLE_IAP_KEY_ID: 'KEY1234567',
    APPLE_IAP_PRIVATE_KEY: key.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    APPLE_IAP_PRODUCT_OWNER: 'owner_monthly',
    APPLE_IAP_PRODUCT_VIEWER: 'viewer_monthly',
  });
  resetAppleApiToken();
  t.after(() => {
    process.env = saved;
  });
}

const jws = (payload: unknown) =>
  `${Buffer.from('{"alg":"ES256"}').toString('base64url')}.${Buffer.from(
    JSON.stringify(payload),
  ).toString('base64url')}.sig`;

interface Purchase {
  accountToken: string | null;
  autoRenew?: number;
  bundleId?: string;
  currency?: string;
  environment?: 'production' | 'sandbox';
  productId: string;
  status: number;
  type?: string;
}

/** A tiny Apple: answers each original transaction id from `purchases`, in production or the sandbox. */
function stubApple(t: test.TestContext, purchases: Record<string, Purchase>) {
  const asked: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    const id = decodeURIComponent(/subscriptions\/([^/?]+)/.exec(url)?.[1] ?? '');
    const purchase = purchases[id];
    const isSandboxCall = url.includes('sandbox');
    asked.push(`${isSandboxCall ? 'sandbox' : 'production'} ${id}`);
    if (!purchase || (purchase.environment === 'sandbox') !== isSandboxCall) {
      return new Response('{}', { status: 404 });
    }
    return new Response(
      JSON.stringify({
        data: [
          {
            lastTransactions: [
              {
                originalTransactionId: id,
                signedRenewalInfo: jws({ autoRenewStatus: purchase.autoRenew ?? 1 }),
                signedTransactionInfo: jws({
                  appAccountToken: purchase.accountToken ?? undefined,
                  bundleId: purchase.bundleId ?? 'app.buynbuild',
                  currency: purchase.currency ?? 'INR',
                  expiresDate: EXPIRY,
                  price: 499_000,
                  productId: purchase.productId,
                  type: purchase.type ?? 'Auto-Renewable Subscription',
                }),
                status: purchase.status,
              },
            ],
          },
        ],
      }),
      { status: 200 },
    );
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return asked;
}

async function setup(t: test.TestContext, premium = { isEnabled: true, isBillingEnabled: true }) {
  useAppleEnv(t);
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const addUser = async (phone: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ('${phone}') returning id`,
      )
    ).rows[0]!.id;
  const userId = await addUser('+919800000001');
  const otherId = await addUser('+919800000002');

  let now = new Date('2027-01-01T00:00:00Z');
  const service = new BillingService(
    new BillingRepository(db as never),
    {
      getForAdmin: async () => ({ ...premium, pricePaise: 49_900 }),
      getOwnerOffer: async () => ({ pricePaise: 99_900 }),
    } as never,
    () => now,
  );
  return {
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    other: { id: otherId },
    pg,
    service,
    user: { id: userId },
  };
}

const bought = (accountToken: string | null, over: Partial<Purchase> = {}): Purchase => ({
  accountToken,
  productId: 'viewer_monthly',
  status: 1,
  ...over,
});

test('a verified purchase makes a member, at Apple’s price, and is recorded as the App Store’s', async (t) => {
  const { service, user, pg } = await setup(t);
  stubApple(t, { '1000': bought(user.id) });

  const view = await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });

  assert.equal(view.isMember, true);
  assert.equal(view.state, 'active');
  assert.equal(view.renewsAt, '2027-02-01T10:00:00.000Z');
  const [row] = (
    await pg.query<{
      gateway: string;
      gateway_subscription_id: string;
      price_paise: string;
      product_id: string;
    }>(
      `select gateway, gateway_subscription_id, price_paise, product_id from billing.subscriptions`,
    )
  ).rows;
  assert.deepEqual(
    { ...row, price_paise: Number(row?.price_paise) },
    {
      gateway: 'apple',
      gateway_subscription_id: '1000',
      price_paise: 49_900,
      product_id: 'viewer_monthly',
    },
  );
});

test('the account token is compared without regard to letter case', async (t) => {
  const { service, user } = await setup(t);
  stubApple(t, { '1000': bought(user.id.toUpperCase()) });

  assert.equal(
    (await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' })).isMember,
    true,
  );
});

test('a purchase for another account, app, product, currency or kind is not a membership', async (t) => {
  const { service, user, other, pg } = await setup(t);
  stubApple(t, {
    '1': bought(other.id),
    '2': bought(null),
    '3': bought(user.id, { productId: 'owner_monthly' }),
    '4': bought(user.id, { currency: 'USD' }),
    '5': bought(user.id, { bundleId: 'other.app' }),
    '6': bought(user.id, { type: 'Consumable' }),
    '7': bought(user.id, { status: 42 }),
  });

  for (const originalTransactionId of ['1', '2', '3', '4', '5', '6', '7', '999']) {
    await assert.rejects(
      service.verifyApple(user, { originalTransactionId, plan: 'viewer' }),
      { code: 'INVALID_PURCHASE' },
      `id ${originalTransactionId}`,
    );
  }
  assert.equal((await pg.query(`select 1 from billing.subscriptions`)).rows.length, 0);
});

test('verifying twice, or restoring, is one membership; someone else cannot claim it', async (t) => {
  const { service, user, other, pg } = await setup(t);
  const purchases = { '1000': bought(user.id) };
  stubApple(t, purchases);

  await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });
  await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });

  assert.equal((await pg.query(`select 1 from billing.subscriptions`)).rows.length, 1);

  purchases['1000'].accountToken = other.id;
  await assert.rejects(
    service.verifyApple(other, { originalTransactionId: '1000', plan: 'viewer' }),
    {
      code: 'PURCHASE_ALREADY_USED',
    },
  );
});

test('a sandbox purchase verifies when production does not know it', async (t) => {
  const { service, user } = await setup(t);
  const asked = stubApple(t, { '1000': bought(user.id, { environment: 'sandbox' }) });

  const view = await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });

  assert.equal(view.isMember, true);
  assert.ok(asked.includes('production 1000') && asked.includes('sandbox 1000'));
});

test('Apple’s word changes the membership: grace keeps it, retry holds it, expiry and refund end it', async (t) => {
  const { service, user, advance } = await setup(t);
  const purchases = { '1000': bought(user.id) };
  stubApple(t, purchases);
  await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });

  const move = async (status: number, autoRenew = 1) => {
    purchases['1000'].status = status;
    purchases['1000'].autoRenew = autoRenew;
    advance(1000);
    await service.recordWebhook('1000');
    return service.membership(user.id);
  };

  assert.equal((await move(4)).isMember, true, 'billing grace period');
  const retry = await move(3);
  assert.equal(retry.isMember, false);
  assert.equal(retry.state, 'on_hold');
  const switchedOff = await move(1, 0);
  assert.equal(switchedOff.isMember, true);
  assert.equal(switchedOff.state, 'cancelled');
  assert.equal(switchedOff.endsAt, '2027-02-01T10:00:00.000Z');
  assert.equal((await move(2)).isMember, false, 'expired');
});

test('a refund removes the membership', async (t) => {
  const { service, user, advance } = await setup(t);
  const purchases = { '1000': bought(user.id) };
  stubApple(t, purchases);
  await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });

  purchases['1000'].status = 5;
  advance(1000);
  await service.recordWebhook('1000');

  assert.equal((await service.membership(user.id)).isMember, false);
});

test('a notification about a subscription nobody verified makes no call to Apple', async (t) => {
  const { service } = await setup(t);
  const asked = stubApple(t, {});

  await assert.doesNotReject(service.recordWebhook('stranger'));
  assert.deepEqual(asked, []);
});

test('App Store subscriptions are cancelled in Apple’s settings, not here', async (t) => {
  const { service, user } = await setup(t);
  stubApple(t, { '1000': bought(user.id) });
  await service.verifyApple(user, { originalTransactionId: '1000', plan: 'viewer' });

  await assert.rejects(service.cancel(user.id), { code: 'MANAGED_BY_APPLE' });
});

test('the owner plan is verified against the owner product, beside the viewer plan', async (t) => {
  const { service, user } = await setup(t);
  stubApple(t, {
    '1': bought(user.id),
    '2': bought(user.id, { productId: 'owner_monthly' }),
  });

  await service.verifyApple(user, { originalTransactionId: '1', plan: 'viewer' });
  await service.verifyApple(user, { originalTransactionId: '2', plan: 'owner' });

  assert.equal(await service.isMember(user.id, 'viewer'), true);
  assert.equal(await service.isMember(user.id, 'owner'), true);
  await assert.rejects(service.verifyApple(user, { originalTransactionId: '1', plan: 'owner' }), {
    code: 'INVALID_PURCHASE',
  });
});

test('one live membership per plan, whichever store it came from', async (t) => {
  const { service, user } = await setup(t);
  stubApple(t, { '1': bought(user.id), '2': bought(user.id) });
  await service.verifyApple(user, { originalTransactionId: '1', plan: 'viewer' });

  await assert.rejects(service.verifyApple(user, { originalTransactionId: '2', plan: 'viewer' }), {
    code: 'ALREADY_SUBSCRIBED',
  });
});

test('nothing is verified while charging is off, or the App Store is not set up', async (t) => {
  const off = await setup(t, { isEnabled: true, isBillingEnabled: false });
  stubApple(t, { '1': bought(off.user.id) });
  await assert.rejects(
    off.service.verifyApple(off.user, { originalTransactionId: '1', plan: 'viewer' }),
    {
      code: 'BILLING_UNAVAILABLE',
    },
  );

  const unset = await setup(t);
  delete process.env.APPLE_IAP_KEY_ID;
  await assert.rejects(
    unset.service.verifyApple(unset.user, { originalTransactionId: '1', plan: 'viewer' }),
    { code: 'BILLING_UNAVAILABLE' },
  );
});

// ---- the notification route ----

async function notificationServer(t: test.TestContext) {
  useAppleEnv(t);
  const looked: string[] = [];
  const app = express();
  app.use(express.json({ limit: '128kb' }));
  app.use(
    '/v1',
    createAppleWebhookRouter({
      recordWebhook: async (id: string) => {
        looked.push(id);
      },
    }),
  );
  app.use(createErrorHandler(pino({ level: 'silent' })));
  const server = app.listen(0);
  t.after(() => server.close());
  const post = (body: unknown) =>
    fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/payments/apple/webhook`, {
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
  return { looked, post };
}

const notice = (data: unknown) => ({ signedPayload: jws({ data, notificationType: 'DID_RENEW' }) });

test('a notification makes the service look at the subscription it names', async (t) => {
  const { looked, post } = await notificationServer(t);

  const response = await post(
    notice({
      bundleId: 'app.buynbuild',
      signedTransactionInfo: jws({ originalTransactionId: '1000' }),
    }),
  );

  assert.equal(response.status, 200);
  assert.deepEqual(looked, ['1000']);
});

test('a test notification, or another app’s, is acknowledged and looks at nothing; garbage is refused', async (t) => {
  const { looked, post } = await notificationServer(t);

  assert.equal((await post({ signedPayload: jws({ notificationType: 'TEST' }) })).status, 200);
  assert.equal(
    (
      await post(
        notice({
          bundleId: 'other.app',
          signedTransactionInfo: jws({ originalTransactionId: '1' }),
        }),
      )
    ).status,
    200,
  );
  assert.equal((await post({ signedPayload: 'junk' })).status, 400);
  assert.equal((await post({})).status, 400);
  assert.deepEqual(looked, []);
});

test('notifications are refused until the App Store is set up', async (t) => {
  const { post } = await notificationServer(t);
  delete process.env.APPLE_IAP_KEY_ID;

  assert.equal((await post(notice({}))).status, 503);
});
