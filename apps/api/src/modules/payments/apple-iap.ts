import { createSign } from 'node:crypto';

import type { SubscriptionStatus } from '../billing/billing.schema.js';
import { timed } from '../../platform/observability/outbound.js';

/**
 * Apple in-app purchase (auto-renewable subscriptions), from the server,
 * without a client library.
 *
 * The iOS app buys from the App Store. What we do is the same as with Cashfree
 * and Google Play: never believe the app or a notification, only ask Apple
 * (`getAppleSubscription`) and read the answer. What Apple returns is signed,
 * but it reaches us over TLS in a call we authenticated ourselves, so the
 * signature adds nothing here and no certificate chain is checked. A
 * notification only names which subscription to look at.
 *
 * Details that are not confirmed in Apple's docs are listed in
 * docs/payments/APPLE_IAP.md ("UNVERIFIED"); each lives in one function here.
 */
const BASE_URL = {
  production: 'https://api.storekit.apple.com',
  sandbox: 'https://api.storekit-sandbox.apple.com',
} as const;
const CALL_TIMEOUT_MS = 10_000;
/** Apple accepts tokens up to an hour old; one is made per half hour and reused. */
const TOKEN_LIFETIME_S = 30 * 60;

export type ApplePlan = 'viewer' | 'owner';

export interface AppleConfig {
  /** The app's bundle id: a transaction for another app is not ours. */
  bundleId: string;
  issuerId: string;
  keyId: string;
  /** The App Store Connect API key (.p8 text). Never logged. */
  privateKey: string;
  products: Record<ApplePlan, string>;
}

export class AppleError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AppleError';
  }
}

/**
 * Reads the setup, or nothing. Null when any part is unset: the Apple
 * Developer account may not exist yet, and the rest of the app has to keep
 * working. Nothing read here is ever logged.
 */
export function readAppleConfig(): AppleConfig | null {
  const keyId = process.env.APPLE_IAP_KEY_ID?.trim();
  const issuerId = process.env.APPLE_IAP_ISSUER_ID?.trim();
  const privateKey = process.env.APPLE_IAP_PRIVATE_KEY?.trim();
  const bundleId = process.env.APPLE_IAP_BUNDLE_ID?.trim();
  const viewer = process.env.APPLE_IAP_PRODUCT_VIEWER?.trim();
  const owner = process.env.APPLE_IAP_PRODUCT_OWNER?.trim();
  if (!keyId || !issuerId || !privateKey || !bundleId || !viewer || !owner) return null;
  // An env var often holds the key with literal "\n".
  return {
    bundleId,
    issuerId,
    keyId,
    privateKey: privateKey.replaceAll('\\n', '\n'),
    products: { owner, viewer },
  };
}

const base64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

let cachedToken: { expiresAt: number; keyId: string; value: string } | null = null;

/** The ES256 token that authorises our calls to the App Store Server API. */
function apiToken(config: AppleConfig, now = Date.now()): string {
  if (cachedToken && cachedToken.keyId === config.keyId && cachedToken.expiresAt - 60_000 > now) {
    return cachedToken.value;
  }
  const issued = Math.floor(now / 1000);
  const unsigned = `${base64url(
    JSON.stringify({ alg: 'ES256', kid: config.keyId, typ: 'JWT' }),
  )}.${base64url(
    JSON.stringify({
      aud: 'appstoreconnect-v1',
      bid: config.bundleId,
      exp: issued + TOKEN_LIFETIME_S,
      iat: issued,
      iss: config.issuerId,
    }),
  )}`;
  const signature = createSign('SHA256')
    .update(unsigned)
    .sign({ dsaEncoding: 'ieee-p1363', key: config.privateKey });
  const value = `${unsigned}.${base64url(signature)}`;
  cachedToken = { expiresAt: now + TOKEN_LIFETIME_S * 1000, keyId: config.keyId, value };
  return value;
}

/** Forgets the cached API token (tests; a rotated key). */
export function resetAppleApiToken(): void {
  cachedToken = null;
}

/** The payload of a signed (JWS) value, unverified, or null when it is not one. */
export function decodeJws(jws: unknown): Record<string, unknown> | null {
  const part = typeof jws === 'string' ? jws.split('.')[1] : undefined;
  if (!part) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export interface AppleSubscription {
  /** Whom the app said the purchase is for (the account id we asked it to set). */
  accountToken: string | null;
  /** False when the member switched renewal off: still paid to the end date. */
  autoRenews: boolean | null;
  bundleId: string | null;
  currency: string | null;
  expiresAt: Date | null;
  originalTransactionId: string;
  /** The price in paise; null when Apple gave none or not in rupees. */
  pricePaise: number | null;
  productId: string | null;
  /** 1 active, 2 expired, 3 billing retry, 4 grace period, 5 revoked. */
  status: number;
  type: string | null;
}

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

/** Apple's price is in thousandths of a unit: 499 rupees is 499000. */
function toPaise(price: unknown, currency: string | null): number | null {
  return currency === 'INR' && typeof price === 'number' && Number.isFinite(price)
    ? Math.round(price / 10)
    : null;
}

async function statusCall(
  config: AppleConfig,
  mode: keyof typeof BASE_URL,
  originalTransactionId: string,
): Promise<unknown> {
  const response = await timed('apple', () =>
    fetch(
      `${BASE_URL[mode]}/inApps/v1/subscriptions/${encodeURIComponent(originalTransactionId)}`,
      {
        headers: { authorization: `Bearer ${apiToken(config)}` },
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      },
    ),
  );
  if (!response.ok) throw new AppleError(`Apple answered ${response.status}`, response.status);
  return response.json();
}

/**
 * What Apple says about a subscription, by its original transaction id: the
 * only source of truth for an iOS membership. Asks production first and the
 * sandbox when production does not know it (App Review and TestFlight buy in
 * the sandbox against the live app).
 */
export async function getAppleSubscription(
  config: AppleConfig,
  originalTransactionId: string,
): Promise<AppleSubscription> {
  let body: unknown;
  try {
    body = await statusCall(config, 'production', originalTransactionId);
  } catch (error) {
    if (!(error instanceof AppleError) || error.status !== 404) throw error;
    body = await statusCall(config, 'sandbox', originalTransactionId);
  }

  const groups = (body as { data?: unknown } | null)?.data;
  const latest = (Array.isArray(groups) ? groups : [])
    .flatMap((group: { lastTransactions?: unknown }) =>
      Array.isArray(group?.lastTransactions) ? (group.lastTransactions as unknown[]) : [],
    )
    .map((entry) => entry as Record<string, unknown>)
    .find((entry) => entry.originalTransactionId === originalTransactionId);
  const transaction = decodeJws(latest?.signedTransactionInfo);
  if (!latest || !transaction || typeof latest.status !== 'number') {
    throw new AppleError('Apple has no such subscription', 404);
  }

  const renewal = decodeJws(latest.signedRenewalInfo);
  const currency = text(transaction.currency);
  const expires =
    typeof transaction.expiresDate === 'number' ? new Date(transaction.expiresDate) : null;
  return {
    accountToken: text(transaction.appAccountToken)?.toLowerCase() ?? null,
    autoRenews: typeof renewal?.autoRenewStatus === 'number' ? renewal.autoRenewStatus === 1 : null,
    bundleId: text(transaction.bundleId),
    currency,
    expiresAt: expires && !Number.isNaN(expires.getTime()) ? expires : null,
    originalTransactionId,
    pricePaise: toPaise(transaction.price, currency),
    productId: text(transaction.productId),
    status: latest.status,
    type: text(transaction.type),
  };
}

/**
 * Apple's status in our words. An unknown status is null, never "pending": a
 * state we have not read about must not grant or take away membership.
 */
export function toAppleState(
  status: number,
  autoRenews: boolean | null,
): SubscriptionStatus | null {
  switch (status) {
    case 1:
      return autoRenews === false ? 'cancelled' : 'active';
    case 4:
      return 'active';
    case 3:
      return 'on_hold';
    case 2:
    case 5:
      return 'expired';
    default:
      return null;
  }
}

/**
 * The subscription a notification is about, or null for anything else (a test
 * message, another app's). Only the id is taken from an unverified body; the
 * service asks Apple what it means, so a forged one costs at most a lookup of
 * a subscription we already hold.
 */
export function originalTransactionIdIn(config: AppleConfig, body: unknown): string | null {
  const note = decodeJws((body as { signedPayload?: unknown } | null)?.signedPayload);
  const data = note?.data as
    | { bundleId?: unknown; signedRenewalInfo?: unknown; signedTransactionInfo?: unknown }
    | undefined;
  if (!data || data.bundleId !== config.bundleId) return null;
  const id =
    decodeJws(data.signedTransactionInfo)?.originalTransactionId ??
    decodeJws(data.signedRenewalInfo)?.originalTransactionId;
  return text(id);
}

/** Whether a body is a notification at all (it has a decodable signed payload). */
export function isNotification(body: unknown): boolean {
  return decodeJws((body as { signedPayload?: unknown } | null)?.signedPayload) !== null;
}
