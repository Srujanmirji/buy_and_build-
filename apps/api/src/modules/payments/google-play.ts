import { createPublicKey, createSign, verify, type JsonWebKeyInput } from 'node:crypto';

type Jwk = JsonWebKeyInput['key'] & { kid?: string };

import type { SubscriptionStatus } from '../billing/billing.schema.js';
import { timed } from '../../platform/observability/outbound.js';

/**
 * Google Play Billing, from the server, without a client library.
 *
 * The app buys a subscription from Google Play. What we do is the same as with
 * Cashfree: never believe the app or a notification, only ask Google
 * (`getPlaySubscription`) with a purchase token and read the answer. A
 * real-time notification (Pub/Sub push) only names which token to look at.
 *
 * Details that are not confirmed in Google's docs are listed in
 * docs/payments/GOOGLE_PLAY.md ("UNVERIFIED") and each lives in one function
 * here, so a test purchase that disagrees is a change in one place.
 */
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
/** Where Google publishes the keys its own tokens (the Pub/Sub push one) are signed with. */
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const PUSH_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const CALL_TIMEOUT_MS = 10_000;
const CERTS_TTL_MS = 60 * 60 * 1000;

export type PlayPlan = 'viewer' | 'owner';

export interface PlayConfig {
  /** The Android app's package name; a token for another app is not ours. */
  packageName: string;
  products: Record<PlayPlan, string>;
  serviceAccount: { email: string; privateKey: string };
  /** What the Pub/Sub push subscription is set to send, to tell a push meant for us. Absent: pushes are refused. */
  push?: { audience: string; email: string };
}

export class PlayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'PlayError';
  }
}

/**
 * Reads the setup, or nothing. Null when any part is unset or unreadable: the
 * Play Console account may not exist yet, and the rest of the app has to keep
 * working. Nothing read here is ever logged.
 */
export function readPlayConfig(): PlayConfig | null {
  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim();
  const viewer = process.env.GOOGLE_PLAY_PRODUCT_VIEWER?.trim();
  const owner = process.env.GOOGLE_PLAY_PRODUCT_OWNER?.trim();
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim();
  if (!packageName || !viewer || !owner || !raw) return null;

  let account: { client_email?: unknown; private_key?: unknown };
  try {
    account = JSON.parse(raw) as typeof account;
  } catch {
    return null;
  }
  if (typeof account.client_email !== 'string' || typeof account.private_key !== 'string') {
    return null;
  }

  const audience = process.env.GOOGLE_PLAY_PUSH_AUDIENCE?.trim();
  const email = process.env.GOOGLE_PLAY_PUSH_EMAIL?.trim();
  return {
    packageName,
    products: { viewer, owner },
    serviceAccount: { email: account.client_email, privateKey: account.private_key },
    ...(audience && email ? { push: { audience, email } } : {}),
  };
}

const base64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

let cachedToken: { email: string; expiresAt: number; value: string } | null = null;

/** A short-lived access token for the service account; reused until a minute before it ends. */
async function accessToken(config: PlayConfig, now = Date.now()): Promise<string> {
  const { email, privateKey } = config.serviceAccount;
  if (cachedToken && cachedToken.email === email && cachedToken.expiresAt - 60_000 > now) {
    return cachedToken.value;
  }
  const issued = Math.floor(now / 1000);
  const unsigned = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(
    JSON.stringify({ aud: TOKEN_URL, exp: issued + 3600, iat: issued, iss: email, scope: SCOPE }),
  )}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(privateKey);
  const response = await timed('google', () =>
    fetch(TOKEN_URL, {
      body: new URLSearchParams({
        assertion: `${unsigned}.${base64url(signature)}`,
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      }),
      method: 'POST',
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    }),
  );
  const body = (await response.json().catch(() => null)) as {
    access_token?: unknown;
    expires_in?: unknown;
  } | null;
  if (!response.ok || typeof body?.access_token !== 'string') {
    throw new PlayError('Google would not give an access token', response.status);
  }
  const lifetime = typeof body.expires_in === 'number' ? body.expires_in : 3600;
  cachedToken = { email, expiresAt: now + lifetime * 1000, value: body.access_token };
  return body.access_token;
}

/** Forgets the cached access token (tests; a revoked key). */
export function resetPlayAccessToken(): void {
  cachedToken = null;
}

async function playCall(
  config: PlayConfig,
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  const authorization = `Bearer ${await accessToken(config)}`;
  const response = await timed('google', () =>
    fetch(`${API}/${encodeURIComponent(config.packageName)}${path}`, {
      ...init,
      headers: { authorization, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    }),
  );
  if (!response.ok) throw new PlayError(`Google Play answered ${response.status}`, response.status);
  const text = await response.text();
  return text ? (JSON.parse(text) as unknown) : {};
}

export interface PlaySubscription {
  /** Whom the app said the purchase is for (the account id we asked it to set). */
  accountId: string | null;
  currency: string | null;
  expiresAt: Date | null;
  isAcknowledged: boolean;
  isTestPurchase: boolean;
  /** The recurring price in paise; null when Google gave none or not in rupees. */
  pricePaise: number | null;
  productId: string | null;
  /** SUBSCRIPTION_STATE_ACTIVE and the rest. */
  state: string;
}

function toPaise(price: { currencyCode?: unknown; nanos?: unknown; units?: unknown } | undefined) {
  if (price?.currencyCode !== 'INR') return null;
  const units = Number(price.units ?? 0);
  const nanos = Number(price.nanos ?? 0);
  if (!Number.isFinite(units) || !Number.isFinite(nanos)) return null;
  return units * 100 + Math.round(nanos / 10_000_000);
}

/** What Google says about a purchase token. The only source of truth for a Play membership. */
export async function getPlaySubscription(
  config: PlayConfig,
  purchaseToken: string,
): Promise<PlaySubscription> {
  const body = (await playCall(
    config,
    `/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
  )) as {
    acknowledgementState?: unknown;
    externalAccountIdentifiers?: { obfuscatedExternalAccountId?: unknown };
    lineItems?: Array<{
      autoRenewingPlan?: { recurringPrice?: Parameters<typeof toPaise>[0] };
      expiryTime?: unknown;
      productId?: unknown;
    }>;
    subscriptionState?: unknown;
    testPurchase?: unknown;
  };
  const line = body.lineItems?.[0];
  const expiry = typeof line?.expiryTime === 'string' ? new Date(line.expiryTime) : null;
  const account = body.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  const price = line?.autoRenewingPlan?.recurringPrice;
  return {
    accountId: typeof account === 'string' && account !== '' ? account.trim() : null,
    currency: typeof price?.currencyCode === 'string' ? price.currencyCode : null,
    expiresAt: expiry && !Number.isNaN(expiry.getTime()) ? expiry : null,
    isAcknowledged: body.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    isTestPurchase: body.testPurchase !== undefined && body.testPurchase !== null,
    pricePaise: toPaise(price),
    productId: typeof line?.productId === 'string' ? line.productId : null,
    state: typeof body.subscriptionState === 'string' ? body.subscriptionState : '',
  };
}

/**
 * Google refunds a purchase that is not acknowledged within about three days,
 * so this runs once we have recorded it as ours. Repeating it is harmless.
 */
export async function acknowledgePlaySubscription(
  config: PlayConfig,
  productId: string,
  purchaseToken: string,
): Promise<void> {
  await playCall(
    config,
    `/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
    { body: '{}', method: 'POST' },
  );
}

/**
 * Google's state in our words. An unknown state is null, never "pending": a
 * state we have not read about must not grant or take away membership.
 */
export function toPlayState(state: string): SubscriptionStatus | null {
  switch (state) {
    case 'SUBSCRIPTION_STATE_ACTIVE':
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD':
      return 'active';
    case 'SUBSCRIPTION_STATE_PENDING':
      return 'pending';
    case 'SUBSCRIPTION_STATE_ON_HOLD':
    case 'SUBSCRIPTION_STATE_PAUSED':
      return 'on_hold';
    case 'SUBSCRIPTION_STATE_CANCELED':
      return 'cancelled';
    case 'SUBSCRIPTION_STATE_EXPIRED':
    case 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED':
      return 'expired';
    default:
      return null;
  }
}

/**
 * The purchase token a Pub/Sub push is about, or null for anything else (a
 * test message, a one-time product, another app's). Only the token is taken;
 * the service asks Google what it means.
 */
export function purchaseTokenIn(config: PlayConfig, body: unknown): string | null {
  const data = (body as { message?: { data?: unknown } } | null)?.message?.data;
  if (typeof data !== 'string') return null;
  let note: {
    packageName?: unknown;
    subscriptionNotification?: { purchaseToken?: unknown };
  };
  try {
    note = JSON.parse(Buffer.from(data, 'base64').toString('utf8')) as typeof note;
  } catch {
    return null;
  }
  const token = note.subscriptionNotification?.purchaseToken;
  return note.packageName === config.packageName && typeof token === 'string' && token !== ''
    ? token
    : null;
}

let cachedCerts: { fetchedAt: number; keys: Jwk[] } | null = null;

async function googleKeys(now: number) {
  if (cachedCerts && now - cachedCerts.fetchedAt < CERTS_TTL_MS) return cachedCerts.keys;
  const response = await timed('google', () =>
    fetch(CERTS_URL, { signal: AbortSignal.timeout(CALL_TIMEOUT_MS) }),
  );
  const body = (await response.json().catch(() => null)) as { keys?: unknown } | null;
  if (!response.ok || !Array.isArray(body?.keys)) {
    throw new PlayError('Could not fetch Google’s signing keys', response.status);
  }
  cachedCerts = { fetchedAt: now, keys: body.keys as Jwk[] };
  return cachedCerts.keys;
}

/** Forgets Google's cached signing keys (tests). */
export function resetPlayCerts(): void {
  cachedCerts = null;
}

/**
 * Whether a Pub/Sub push really came from our subscription: the bearer token
 * is a Google-signed JWT for the audience and service account we configured.
 * Any doubt is false.
 */
export async function isGenuinePush(
  config: PlayConfig,
  authorization: string | undefined,
  now = Date.now(),
): Promise<boolean> {
  if (!config.push) return false;
  const token = /^Bearer (.+)$/i.exec(authorization ?? '')?.[1];
  const parts = token?.split('.');
  if (!parts || parts.length !== 3) return false;
  const [head, payload, signature] = parts as [string, string, string];
  try {
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8')) as {
      alg?: unknown;
      kid?: unknown;
    };
    if (header.alg !== 'RS256') return false;
    const jwk = (await googleKeys(now)).find((key) => key.kid === header.kid);
    if (!jwk) return false;
    const isSigned = verify(
      'RSA-SHA256',
      Buffer.from(`${head}.${payload}`),
      createPublicKey({ format: 'jwk', key: jwk }),
      Buffer.from(signature, 'base64url'),
    );
    if (!isSigned) return false;

    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      aud?: unknown;
      email?: unknown;
      email_verified?: unknown;
      exp?: unknown;
      iss?: unknown;
    };
    return (
      typeof claims.iss === 'string' &&
      PUSH_ISSUERS.includes(claims.iss) &&
      claims.aud === config.push.audience &&
      claims.email === config.push.email &&
      claims.email_verified === true &&
      typeof claims.exp === 'number' &&
      claims.exp * 1000 > now
    );
  } catch {
    return false;
  }
}
