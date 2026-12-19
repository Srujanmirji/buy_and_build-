import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';

import {
  acknowledgePlaySubscription,
  getPlaySubscription,
  isGenuinePush,
  purchaseTokenIn,
  readPlayConfig,
  resetPlayAccessToken,
  resetPlayCerts,
  toPlayState,
  type PlayConfig,
} from './google-play.js';

const realFetch = globalThis.fetch;
const serviceKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const googleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });

const CONFIG: PlayConfig = {
  packageName: 'app.buynbuild',
  products: { owner: 'owner_monthly', viewer: 'viewer_monthly' },
  push: {
    audience: 'https://api.example.test/hook',
    email: 'push@example.iam.gserviceaccount.com',
  },
  serviceAccount: {
    email: 'svc@example.iam.gserviceaccount.com',
    privateKey: serviceKey.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  },
};

interface Seen {
  body: string | null;
  method: string;
  url: string;
}

/** Answers Google's token endpoint and the Play API from `play`, recording what was asked. */
function fakeGoogle(play: (url: string) => { body: unknown; status: number }): Seen[] {
  const seen: Seen[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const address = String(url);
    seen.push({
      body: init?.body === undefined || init.body === null ? null : String(init.body),
      method: init?.method ?? 'GET',
      url: address,
    });
    if (address.startsWith('https://oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), {
        status: 200,
      });
    }
    if (address.endsWith('/oauth2/v3/certs')) {
      const jwk = googleKey.publicKey.export({ format: 'jwk' });
      return new Response(JSON.stringify({ keys: [{ ...jwk, kid: 'k1' }] }), { status: 200 });
    }
    const reply = play(address);
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }) as typeof fetch;
  return seen;
}

beforeEach(() => {
  resetPlayAccessToken();
  resetPlayCerts();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('reads a purchase as Google has it: state, product, buyer, rupee price, expiry', async () => {
  const seen = fakeGoogle(() => ({
    body: {
      acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
      externalAccountIdentifiers: { obfuscatedExternalAccountId: 'user-1' },
      lineItems: [
        {
          autoRenewingPlan: { recurringPrice: { currencyCode: 'INR', nanos: 0, units: '499' } },
          expiryTime: '2027-02-01T10:00:00Z',
          productId: 'viewer_monthly',
        },
      ],
      subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    },
    status: 200,
  }));

  const live = await getPlaySubscription(CONFIG, 'tok/en');

  assert.equal(live.state, 'SUBSCRIPTION_STATE_ACTIVE');
  assert.equal(live.productId, 'viewer_monthly');
  assert.equal(live.accountId, 'user-1');
  assert.equal(live.pricePaise, 49_900);
  assert.equal(live.isAcknowledged, false);
  assert.equal(live.expiresAt?.toISOString(), '2027-02-01T10:00:00.000Z');
  const call = seen.find((entry) => entry.url.includes('subscriptionsv2'));
  assert.ok(
    call?.url.endsWith('/applications/app.buynbuild/purchases/subscriptionsv2/tokens/tok%2Fen'),
  );
});

test('a price that is not in rupees is not a price', async () => {
  fakeGoogle(() => ({
    body: {
      lineItems: [{ autoRenewingPlan: { recurringPrice: { currencyCode: 'USD', units: '5' } } }],
      subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    },
    status: 200,
  }));

  assert.equal((await getPlaySubscription(CONFIG, 't')).pricePaise, null);
});

test('the access token is signed by the service account and reused', async () => {
  const seen = fakeGoogle(() => ({ body: {}, status: 200 }));

  await getPlaySubscription(CONFIG, 'a');
  await getPlaySubscription(CONFIG, 'b');

  const grants = seen.filter((entry) =>
    entry.url.startsWith('https://oauth2.googleapis.com/token'),
  );
  assert.equal(grants.length, 1);
  const jwt = new URLSearchParams(grants[0]?.body ?? '').get('assertion') ?? '';
  const [head, payload, signature] = jwt.split('.') as [string, string, string];
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { iss: string };
  assert.equal(claims.iss, CONFIG.serviceAccount.email);
  assert.ok(
    verify(
      'RSA-SHA256',
      Buffer.from(`${head}.${payload}`),
      serviceKey.publicKey,
      Buffer.from(signature, 'base64url'),
    ),
  );
});

test('Google refusing a token is an error with its status, not an empty membership', async () => {
  fakeGoogle(() => ({ body: { error: {} }, status: 404 }));

  await assert.rejects(getPlaySubscription(CONFIG, 'gone'), { status: 404 });
});

test('acknowledges a purchase for its product', async () => {
  const seen = fakeGoogle(() => ({ body: {}, status: 200 }));

  await acknowledgePlaySubscription(CONFIG, 'viewer_monthly', 'tok');

  const call = seen.find((entry) => entry.url.endsWith(':acknowledge'));
  assert.equal(call?.method, 'POST');
  assert.ok(call?.url.includes('/purchases/subscriptions/viewer_monthly/tokens/tok:acknowledge'));
});

test('Google’s states map to ours; an unknown one changes nothing', () => {
  assert.equal(toPlayState('SUBSCRIPTION_STATE_ACTIVE'), 'active');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_IN_GRACE_PERIOD'), 'active');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_PENDING'), 'pending');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_ON_HOLD'), 'on_hold');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_PAUSED'), 'on_hold');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_CANCELED'), 'cancelled');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_EXPIRED'), 'expired');
  assert.equal(toPlayState('SUBSCRIPTION_STATE_SOMETHING_NEW'), null);
  assert.equal(toPlayState(''), null);
});

const push = (message: unknown) => ({
  message: { data: Buffer.from(JSON.stringify(message)).toString('base64') },
});

test('a push names a token only for our app and a subscription notification', () => {
  const ours = push({
    packageName: 'app.buynbuild',
    subscriptionNotification: { purchaseToken: 'abc' },
  });
  assert.equal(purchaseTokenIn(CONFIG, ours), 'abc');
  assert.equal(
    purchaseTokenIn(
      CONFIG,
      push({ packageName: 'other.app', subscriptionNotification: { purchaseToken: 'abc' } }),
    ),
    null,
  );
  assert.equal(
    purchaseTokenIn(CONFIG, push({ packageName: 'app.buynbuild', testNotification: {} })),
    null,
  );
  assert.equal(purchaseTokenIn(CONFIG, { message: { data: '%%%' } }), null);
  assert.equal(purchaseTokenIn(CONFIG, null), null);
});

function pushToken(
  overrides: Record<string, unknown> = {},
  key = googleKey.privateKey,
  kid = 'k1',
) {
  const head = Buffer.from(JSON.stringify({ alg: 'RS256', kid })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      aud: CONFIG.push?.audience,
      email: CONFIG.push?.email,
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 600,
      iss: 'https://accounts.google.com',
      ...overrides,
    }),
  ).toString('base64url');
  const signature = createSign('RSA-SHA256')
    .update(`${head}.${payload}`)
    .sign(key)
    .toString('base64url');
  return `Bearer ${head}.${payload}.${signature}`;
}

test('accepts a push signed by Google for our audience and service account', async () => {
  fakeGoogle(() => ({ body: {}, status: 200 }));

  assert.equal(await isGenuinePush(CONFIG, pushToken()), true);
});

test('refuses a push with a wrong signature, audience, account, expiry or no header', async () => {
  fakeGoogle(() => ({ body: {}, status: 200 }));
  const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;

  assert.equal(await isGenuinePush(CONFIG, pushToken({}, stranger)), false);
  assert.equal(await isGenuinePush(CONFIG, pushToken({ aud: 'https://evil.test' })), false);
  assert.equal(await isGenuinePush(CONFIG, pushToken({ email: 'x@evil.test' })), false);
  assert.equal(await isGenuinePush(CONFIG, pushToken({ email_verified: false })), false);
  assert.equal(await isGenuinePush(CONFIG, pushToken({ iss: 'https://evil.test' })), false);
  assert.equal(
    await isGenuinePush(CONFIG, pushToken({ exp: Math.floor(Date.now() / 1000) - 5 })),
    false,
  );
  assert.equal(await isGenuinePush(CONFIG, pushToken({}, googleKey.privateKey, 'unknown')), false);
  assert.equal(await isGenuinePush(CONFIG, undefined), false);
  assert.equal(await isGenuinePush(CONFIG, 'Bearer not.a.jwt'), false);
});

test('pushes are refused when no push audience is set up', async () => {
  fakeGoogle(() => ({ body: {}, status: 200 }));
  const { push: _unused, ...withoutPush } = CONFIG;

  assert.equal(await isGenuinePush(withoutPush, pushToken()), false);
});

test('the setup is read from the environment, or is nothing', () => {
  const names = [
    'GOOGLE_PLAY_PACKAGE_NAME',
    'GOOGLE_PLAY_PRODUCT_VIEWER',
    'GOOGLE_PLAY_PRODUCT_OWNER',
    'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON',
    'GOOGLE_PLAY_PUSH_AUDIENCE',
    'GOOGLE_PLAY_PUSH_EMAIL',
  ];
  const saved = names.map((name) => [name, process.env[name]] as const);
  try {
    for (const name of names) delete process.env[name];
    assert.equal(readPlayConfig(), null);

    process.env.GOOGLE_PLAY_PACKAGE_NAME = 'app.buynbuild';
    process.env.GOOGLE_PLAY_PRODUCT_VIEWER = 'v';
    process.env.GOOGLE_PLAY_PRODUCT_OWNER = 'o';
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = 'not json';
    assert.equal(readPlayConfig(), null);

    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = JSON.stringify({
      client_email: 'e',
      private_key: 'k',
    });
    const config = readPlayConfig();
    assert.equal(config?.products.owner, 'o');
    assert.equal(config?.push, undefined);

    process.env.GOOGLE_PLAY_PUSH_AUDIENCE = 'aud';
    process.env.GOOGLE_PLAY_PUSH_EMAIL = 'who';
    assert.deepEqual(readPlayConfig()?.push, { audience: 'aud', email: 'who' });
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
