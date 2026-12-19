import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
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

import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { resetPlayAccessToken, resetPlayCerts } from '../payments/google-play.js';
import { BillingRepository } from './billing.repository.js';
import { BillingService } from './billing.service.js';
import { createPlayWebhookRouter } from './play-webhook.routes.js';

/**
 * A Google Play membership against real Postgres and the real migrations.
 * Google is a stand-in for fetch: what it answers is the only thing believed.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const serviceKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const googleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });

const AUDIENCE = 'https://api.example.test/v1/payments/google-play/webhook';
const PUSH_EMAIL = 'push@example.iam.gserviceaccount.com';
const EXPIRY = '2027-02-01T10:00:00Z';

function useGoogleEnv(t: test.TestContext) {
  const saved = { ...process.env };
  Object.assign(process.env, {
    GOOGLE_PLAY_PACKAGE_NAME: 'app.buynbuild',
    GOOGLE_PLAY_PRODUCT_OWNER: 'owner_monthly',
    GOOGLE_PLAY_PRODUCT_VIEWER: 'viewer_monthly',
    GOOGLE_PLAY_PUSH_AUDIENCE: AUDIENCE,
    GOOGLE_PLAY_PUSH_EMAIL: PUSH_EMAIL,
    GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: 'svc@example.iam.gserviceaccount.com',
      private_key: serviceKey.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    }),
  });
  resetPlayAccessToken();
  resetPlayCerts();
  t.after(() => {
    process.env = saved;
  });
}

interface Purchase {
  accountId: string | null;
  acknowledged: boolean;
  currency: string;
  productId: string;
  state: string;
  status?: number;
}

/** A tiny Google: answers each token from `purchases` and remembers acknowledgements. */
function stubGoogle(t: test.TestContext, purchases: Record<string, Purchase>) {
  const acknowledged: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return json({ access_token: 'tok', expires_in: 3600 });
    }
    if (url.endsWith('/oauth2/v3/certs')) {
      return json({ keys: [{ ...googleKey.publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    }
    const ack = /subscriptions\/[^/]+\/tokens\/([^/:]+):acknowledge$/.exec(url);
    if (ack?.[1] && init?.method === 'POST') {
      const token = decodeURIComponent(ack[1]);
      acknowledged.push(token);
      if (purchases[token]) purchases[token].acknowledged = true;
      return json({});
    }
    const read = /subscriptionsv2\/tokens\/([^/]+)$/.exec(url);
    const purchase = read?.[1] ? purchases[decodeURIComponent(read[1])] : undefined;
    if (!purchase) return new Response('{}', { status: 404 });
    if (purchase.status) return new Response('{}', { status: purchase.status });
    return json({
      acknowledgementState: purchase.acknowledged
        ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'
        : 'ACKNOWLEDGEMENT_STATE_PENDING',
      externalAccountIdentifiers: purchase.accountId
        ? { obfuscatedExternalAccountId: purchase.accountId }
        : {},
      lineItems: [
        {
          autoRenewingPlan: {
            recurringPrice: { currencyCode: purchase.currency, nanos: 0, units: '499' },
          },
          expiryTime: EXPIRY,
          productId: purchase.productId,
        },
      ],
      subscriptionState: purchase.state,
    });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return { acknowledged };
}

const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });

async function setup(t: test.TestContext, premium = { isEnabled: true, isBillingEnabled: true }) {
  useGoogleEnv(t);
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

const bought = (accountId: string | null, over: Partial<Purchase> = {}): Purchase => ({
  accountId,
  acknowledged: false,
  currency: 'INR',
  productId: 'viewer_monthly',
  state: 'SUBSCRIPTION_STATE_ACTIVE',
  ...over,
});

test('a verified purchase makes a member, at Google’s price, and is acknowledged', async (t) => {
  const { service, user, pg } = await setup(t);
  // The account id the app set at purchase is the member's own id.
  const purchases = { 'tok-1': bought(user.id) };
  stubGoogle(t, purchases);

  const view = await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });

  assert.equal(view.isMember, true);
  assert.equal(view.state, 'active');
  assert.equal(view.renewsAt, '2027-02-01T10:00:00.000Z');
  const [row] = (
    await pg.query<{ gateway: string; price_paise: string; product_id: string }>(
      `select gateway, price_paise, product_id from billing.subscriptions`,
    )
  ).rows;
  assert.deepEqual(
    { ...row, price_paise: Number(row?.price_paise) },
    { gateway: 'play', price_paise: 49_900, product_id: 'viewer_monthly' },
  );
  assert.equal(purchases['tok-1'].acknowledged, true);
});

test('a purchase for another account, product or in another currency is not a membership', async (t) => {
  const { service, user, other, pg } = await setup(t);
  stubGoogle(t, {
    'not-mine': bought(other.id),
    'no-account': bought(null),
    'wrong-product': bought(user.id, { productId: 'owner_monthly' }),
    dollars: bought(user.id, { currency: 'USD' }),
    unknown: bought(user.id, { state: 'SUBSCRIPTION_STATE_FROM_THE_FUTURE' }),
  });

  for (const purchaseToken of ['not-mine', 'no-account', 'wrong-product', 'dollars', 'unknown']) {
    await assert.rejects(service.verifyPlay(user, { plan: 'viewer', purchaseToken }), {
      code: 'INVALID_PURCHASE',
    });
  }
  await assert.rejects(service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'nope' }), {
    code: 'INVALID_PURCHASE',
  });
  assert.equal(
    (await pg.query(`select 1 from billing.subscriptions`)).rows.length,
    0,
    'nothing is recorded for a purchase that is not theirs',
  );
});

test('verifying twice is one membership; someone else cannot claim the same token', async (t) => {
  const { service, user, other, pg } = await setup(t);
  const purchases = { 'tok-1': bought(user.id) };
  const google = stubGoogle(t, purchases);

  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });
  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });

  assert.equal((await pg.query(`select 1 from billing.subscriptions`)).rows.length, 1);
  assert.deepEqual(google.acknowledged, ['tok-1'], 'acknowledged once, not on every look');

  purchases['tok-1'].accountId = other.id;
  await assert.rejects(service.verifyPlay(other, { plan: 'viewer', purchaseToken: 'tok-1' }), {
    code: 'PURCHASE_ALREADY_USED',
  });
});

test('Google saying it ended ends the membership; cancelled keeps it to the paid date', async (t) => {
  const { service, user, advance } = await setup(t);
  const purchases = { 'tok-1': bought(user.id) };
  stubGoogle(t, purchases);
  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });

  purchases['tok-1'].state = 'SUBSCRIPTION_STATE_CANCELED';
  advance(1000);
  await service.recordWebhook('tok-1');
  const cancelled = await service.membership(user.id);
  assert.equal(cancelled.isMember, true);
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(cancelled.endsAt, '2027-02-01T10:00:00.000Z');

  purchases['tok-1'].state = 'SUBSCRIPTION_STATE_EXPIRED';
  advance(1000);
  await service.recordWebhook('tok-1');
  assert.equal((await service.membership(user.id)).isMember, false);
});

test('a payment problem puts it on hold: no membership, and Google’s word is final', async (t) => {
  const { service, user, advance } = await setup(t);
  const purchases = { 'tok-1': bought(user.id) };
  stubGoogle(t, purchases);
  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });

  purchases['tok-1'].state = 'SUBSCRIPTION_STATE_ON_HOLD';
  advance(1000);
  await service.recordWebhook('tok-1');

  const view = await service.membership(user.id);
  assert.equal(view.isMember, false);
  assert.equal(view.state, 'on_hold');
});

test('a notification about a token nobody verified is ignored', async (t) => {
  const { service } = await setup(t);
  stubGoogle(t, {});

  await assert.doesNotReject(service.recordWebhook('stranger'));
});

test('Play subscriptions are cancelled in Google Play, not here', async (t) => {
  const { service, user } = await setup(t);
  stubGoogle(t, { 'tok-1': bought(user.id) });
  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });

  await assert.rejects(service.cancel(user.id), { code: 'MANAGED_BY_GOOGLE_PLAY' });
});

test('the owner plan is verified against the owner product, and both plans can be held', async (t) => {
  const { service, user } = await setup(t);
  stubGoogle(t, {
    'tok-v': bought(user.id),
    'tok-o': bought(user.id, { productId: 'owner_monthly' }),
  });

  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-v' });
  await service.verifyPlay(user, { plan: 'owner', purchaseToken: 'tok-o' });

  assert.equal(await service.isMember(user.id, 'viewer'), true);
  assert.equal(await service.isMember(user.id, 'owner'), true);
  await assert.rejects(service.verifyPlay(user, { plan: 'owner', purchaseToken: 'tok-v' }), {
    code: 'INVALID_PURCHASE',
  });
});

test('a second live membership for the same plan is refused', async (t) => {
  const { service, user } = await setup(t);
  stubGoogle(t, { 'tok-1': bought(user.id), 'tok-2': bought(user.id) });
  await service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' });

  await assert.rejects(service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-2' }), {
    code: 'ALREADY_SUBSCRIBED',
  });
});

test('nothing is verified while charging is off, or Play is not set up', async (t) => {
  const off = await setup(t, { isEnabled: true, isBillingEnabled: false });
  stubGoogle(t, { 'tok-1': bought(off.user.id) });
  await assert.rejects(
    off.service.verifyPlay(off.user, { plan: 'viewer', purchaseToken: 'tok-1' }),
    {
      code: 'BILLING_UNAVAILABLE',
    },
  );

  const unset = await setup(t);
  delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  await assert.rejects(
    unset.service.verifyPlay(unset.user, { plan: 'viewer', purchaseToken: 'tok-1' }),
    { code: 'BILLING_UNAVAILABLE' },
  );
});

test('Google being down is an error to retry, not a refusal', async (t) => {
  const { service, user } = await setup(t);
  stubGoogle(t, { 'tok-1': bought(user.id, { status: 503 }) });

  await assert.rejects(
    service.verifyPlay(user, { plan: 'viewer', purchaseToken: 'tok-1' }),
    (error: unknown) => (error as { code?: string }).code !== 'INVALID_PURCHASE',
  );
});

// ---- the Pub/Sub push route ----

function pushAuth(over: Record<string, unknown> = {}, key = googleKey.privateKey) {
  const head = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      aud: AUDIENCE,
      email: PUSH_EMAIL,
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 600,
      iss: 'https://accounts.google.com',
      ...over,
    }),
  ).toString('base64url');
  const signature = createSign('RSA-SHA256')
    .update(`${head}.${payload}`)
    .sign(key)
    .toString('base64url');
  return `Bearer ${head}.${payload}.${signature}`;
}

async function pushServer(t: test.TestContext) {
  useGoogleEnv(t);
  const looked: string[] = [];
  const app = express();
  app.use(express.json());
  app.use(
    '/v1',
    createPlayWebhookRouter({
      recordWebhook: async (id: string) => {
        looked.push(id);
      },
    }),
  );
  app.use(createErrorHandler(pino({ level: 'silent' })));
  const server = app.listen(0);
  t.after(() => server.close());
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) =>
    String(input).startsWith('http://127.0.0.1')
      ? realFetch(input, init)
      : String(input).endsWith('/oauth2/v3/certs')
        ? json({ keys: [{ ...googleKey.publicKey.export({ format: 'jwk' }), kid: 'k1' }] })
        : new Response('{}', { status: 404 })) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const post = (authorization: string | undefined, body: unknown) =>
    fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/payments/google-play/webhook`,
      {
        body: JSON.stringify(body),
        headers: {
          'content-type': 'application/json',
          ...(authorization ? { authorization } : {}),
        },
        method: 'POST',
      },
    );
  return { looked, post };
}

const message = (purchaseToken: string, packageName = 'app.buynbuild') => ({
  message: {
    data: Buffer.from(
      JSON.stringify({ packageName, subscriptionNotification: { purchaseToken } }),
    ).toString('base64'),
  },
});

test('a genuine push makes the service look at the token it names', async (t) => {
  const { looked, post } = await pushServer(t);

  const response = await post(pushAuth(), message('tok-1'));

  assert.equal(response.status, 200);
  assert.deepEqual(looked, ['tok-1']);
});

test('a push that is not from Google, or not about our app, looks at nothing', async (t) => {
  const { looked, post } = await pushServer(t);
  const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;

  assert.equal((await post(undefined, message('a'))).status, 400);
  assert.equal((await post(pushAuth({}, stranger), message('a'))).status, 400);
  assert.equal((await post(pushAuth({ aud: 'https://evil.test' }), message('a'))).status, 400);
  // Genuine, but another app's: acknowledged so Pub/Sub stops, nothing looked up.
  assert.equal((await post(pushAuth(), message('a', 'other.app'))).status, 200);
  assert.deepEqual(looked, []);
});

test('pushes are refused until Play is set up', async (t) => {
  const { post } = await pushServer(t);
  delete process.env.GOOGLE_PLAY_PUSH_AUDIENCE;

  assert.equal((await post(pushAuth(), message('a'))).status, 503);
});
