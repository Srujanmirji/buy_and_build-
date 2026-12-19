import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';

import {
  decodeJws,
  getAppleSubscription,
  isNotification,
  originalTransactionIdIn,
  readAppleConfig,
  resetAppleApiToken,
  toAppleState,
  type AppleConfig,
} from './apple-iap.js';

const realFetch = globalThis.fetch;
const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

const CONFIG: AppleConfig = {
  bundleId: 'app.buynbuild',
  issuerId: 'issuer-1',
  keyId: 'KEY1234567',
  privateKey: key.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  products: { owner: 'owner_monthly', viewer: 'viewer_monthly' },
};

/** A JWS-shaped value: Apple's signature is not checked, only the payload is read. */
const jws = (payload: unknown) =>
  `${Buffer.from('{"alg":"ES256"}').toString('base64url')}.${Buffer.from(
    JSON.stringify(payload),
  ).toString('base64url')}.sig`;

const subscription = (
  over: Record<string, unknown> = {},
  renewal: unknown = { autoRenewStatus: 1 },
) => ({
  data: [
    {
      lastTransactions: [
        {
          originalTransactionId: '1000',
          signedRenewalInfo: jws(renewal),
          signedTransactionInfo: jws({
            appAccountToken: 'USER-1',
            bundleId: 'app.buynbuild',
            currency: 'INR',
            expiresDate: Date.parse('2027-02-01T10:00:00Z'),
            price: 499_000,
            productId: 'viewer_monthly',
            type: 'Auto-Renewable Subscription',
            ...over,
          }),
          status: 1,
        },
      ],
    },
  ],
});

interface Seen {
  authorization: string | null;
  url: string;
}

/** Answers by host: production first, sandbox second, recording what was asked. */
function fakeApple(answers: {
  production: [number, unknown];
  sandbox?: [number, unknown];
}): Seen[] {
  const seen: Seen[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const address = String(url);
    seen.push({ authorization: new Headers(init?.headers).get('authorization'), url: address });
    const [status, body] = address.includes('sandbox')
      ? (answers.sandbox ?? [404, {}])
      : answers.production;
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return seen;
}

beforeEach(resetAppleApiToken);
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('reads a subscription as Apple has it: product, buyer, rupee price, expiry, renewal', async () => {
  const seen = fakeApple({ production: [200, subscription()] });

  const live = await getAppleSubscription(CONFIG, '1000');

  assert.equal(live.status, 1);
  assert.equal(live.productId, 'viewer_monthly');
  assert.equal(live.accountToken, 'user-1', 'the account token is compared in lower case');
  assert.equal(live.pricePaise, 49_900);
  assert.equal(live.autoRenews, true);
  assert.equal(live.bundleId, 'app.buynbuild');
  assert.equal(live.expiresAt?.toISOString(), '2027-02-01T10:00:00.000Z');
  assert.equal(seen.length, 1);
  assert.ok(seen[0]?.url.startsWith('https://api.storekit.apple.com/inApps/v1/subscriptions/1000'));
});

test('the API token is ES256 for our key, issuer and bundle, and reused', async () => {
  const seen = fakeApple({ production: [200, subscription()] });

  await getAppleSubscription(CONFIG, '1000');
  await getAppleSubscription(CONFIG, '1000');

  assert.equal(seen[0]?.authorization, seen[1]?.authorization);
  const [head, payload, signature] = (seen[0]?.authorization ?? '')
    .replace('Bearer ', '')
    .split('.') as [string, string, string];
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url').toString()), {
    alg: 'ES256',
    kid: 'KEY1234567',
    typ: 'JWT',
  });
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<
    string,
    unknown
  >;
  assert.equal(claims.iss, 'issuer-1');
  assert.equal(claims.bid, 'app.buynbuild');
  assert.equal(claims.aud, 'appstoreconnect-v1');
  assert.ok(Number(claims.exp) - Number(claims.iat) <= 3600);
  assert.ok(
    verify(
      'SHA256',
      Buffer.from(`${head}.${payload}`),
      { dsaEncoding: 'ieee-p1363', key: key.publicKey },
      Buffer.from(signature, 'base64url'),
    ),
  );
});

test('a transaction production does not know is looked up in the sandbox', async () => {
  const seen = fakeApple({ production: [404, {}], sandbox: [200, subscription()] });

  const live = await getAppleSubscription(CONFIG, '1000');

  assert.equal(live.productId, 'viewer_monthly');
  assert.ok(seen[1]?.url.startsWith('https://api.storekit-sandbox.apple.com/'));
});

test('another subscription’s transaction, or an unknown one, is not a purchase', async () => {
  fakeApple({ production: [200, subscription()] });
  await assert.rejects(getAppleSubscription(CONFIG, '2000'), { status: 404 });

  fakeApple({ production: [404, {}], sandbox: [404, {}] });
  await assert.rejects(getAppleSubscription(CONFIG, '1000'), { status: 404 });
});

test('Apple failing is an error with its status, not an empty membership', async () => {
  fakeApple({ production: [500, {}] });

  await assert.rejects(getAppleSubscription(CONFIG, '1000'), { status: 500 });
});

test('a price that is not in rupees is not a price', async () => {
  fakeApple({ production: [200, subscription({ currency: 'USD' })] });

  assert.equal((await getAppleSubscription(CONFIG, '1000')).pricePaise, null);
});

test('Apple’s statuses map to ours; renewal switched off is cancelled; unknown changes nothing', () => {
  assert.equal(toAppleState(1, true), 'active');
  assert.equal(toAppleState(1, null), 'active');
  assert.equal(toAppleState(1, false), 'cancelled');
  assert.equal(toAppleState(4, false), 'active');
  assert.equal(toAppleState(3, true), 'on_hold');
  assert.equal(toAppleState(2, true), 'expired');
  assert.equal(toAppleState(5, true), 'expired');
  assert.equal(toAppleState(99, true), null);
});

const notice = (data: unknown) => ({ signedPayload: jws({ data, notificationType: 'DID_RENEW' }) });

test('a notification names a subscription only for our app', () => {
  const ours = notice({
    bundleId: 'app.buynbuild',
    signedTransactionInfo: jws({ originalTransactionId: '1000' }),
  });
  assert.equal(originalTransactionIdIn(CONFIG, ours), '1000');
  assert.equal(
    originalTransactionIdIn(
      CONFIG,
      notice({ bundleId: 'app.buynbuild', signedRenewalInfo: jws({ originalTransactionId: '7' }) }),
    ),
    '7',
  );
  assert.equal(
    originalTransactionIdIn(
      CONFIG,
      notice({
        bundleId: 'other.app',
        signedTransactionInfo: jws({ originalTransactionId: '1000' }),
      }),
    ),
    null,
  );
  assert.equal(
    originalTransactionIdIn(CONFIG, { signedPayload: jws({ notificationType: 'TEST' }) }),
    null,
  );
  assert.equal(originalTransactionIdIn(CONFIG, { signedPayload: 'junk' }), null);
  assert.equal(originalTransactionIdIn(CONFIG, null), null);
});

test('a test notification is still a notification; garbage is not', () => {
  assert.equal(isNotification({ signedPayload: jws({ notificationType: 'TEST' }) }), true);
  assert.equal(isNotification({ signedPayload: 'junk' }), false);
  assert.equal(isNotification({}), false);
  assert.equal(decodeJws(jws([1, 2])), null);
});

test('the setup is read from the environment, or is nothing', () => {
  const names = [
    'APPLE_IAP_KEY_ID',
    'APPLE_IAP_ISSUER_ID',
    'APPLE_IAP_PRIVATE_KEY',
    'APPLE_IAP_BUNDLE_ID',
    'APPLE_IAP_PRODUCT_VIEWER',
    'APPLE_IAP_PRODUCT_OWNER',
  ];
  const saved = names.map((name) => [name, process.env[name]] as const);
  try {
    for (const name of names) delete process.env[name];
    assert.equal(readAppleConfig(), null);

    process.env.APPLE_IAP_KEY_ID = 'k';
    process.env.APPLE_IAP_ISSUER_ID = 'i';
    process.env.APPLE_IAP_PRIVATE_KEY = 'line1\\nline2';
    process.env.APPLE_IAP_BUNDLE_ID = 'b';
    process.env.APPLE_IAP_PRODUCT_VIEWER = 'v';
    assert.equal(readAppleConfig(), null, 'a product is missing');

    process.env.APPLE_IAP_PRODUCT_OWNER = 'o';
    const config = readAppleConfig();
    assert.equal(config?.privateKey, 'line1\nline2');
    assert.equal(config?.products.owner, 'o');
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
