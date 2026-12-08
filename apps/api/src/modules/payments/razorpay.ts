import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Razorpay, without the SDK.
 *
 * Creating an order is one authenticated POST and verifying a payment is an
 * HMAC. A dependency for that is supply-chain surface bought with nothing.
 *
 * Keys live in the environment and never reach the browser. KEY_ID is public by
 * design — the checkout widget needs it — but KEY_SECRET signs and verifies
 * payments, so anything holding it can forge a settled order.
 */
const RAZORPAY_API = 'https://api.razorpay.com/v1';

/** A Razorpay call that hangs must not hold a request, or the reconciler, forever. */
const RAZORPAY_TIMEOUT_MS = 10_000;

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
}

/**
 * Reads the keys, or nothing.
 *
 * Returns null rather than throwing when unset: the client's merchant KYC is
 * still in progress, and the rest of the app has to keep working meanwhile.
 * Checkout falls back to the pay-on-delivery flow it has today.
 */
export function readRazorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

/** Test keys are prefixed; live money should never move by accident in dev. */
export function isTestKey(config: RazorpayConfig): boolean {
  return config.keyId.startsWith('rzp_test_');
}

export interface RazorpayOrder {
  amount: number;
  currency: string;
  id: string;
}

/**
 * Creates the Razorpay order the checkout widget will collect against.
 *
 * The amount comes from our own order row, never from the browser — the same
 * rule the catalogue pricing follows, and for the same reason.
 */
export async function createRazorpayOrder(
  config: RazorpayConfig,
  input: { amountPaise: number; receipt: string },
): Promise<RazorpayOrder> {
  const response = await fetch(`${RAZORPAY_API}/orders`, {
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: 'INR',
      receipt: input.receipt,
    }),
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    method: 'POST',
    signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Razorpay refused the order (${response.status}): ${detail.slice(0, 200)}`);
  }

  return (await response.json()) as RazorpayOrder;
}

/**
 * Whether this payment really came from Razorpay.
 *
 * The browser tells us a payment succeeded, and the browser is not a source of
 * truth about money. Razorpay signs `order_id|payment_id` with the key secret;
 * only someone holding that secret can produce the signature, so checking it is
 * what separates a real payment from a POST anybody can write by hand.
 *
 * Compared in constant time. A byte-by-byte comparison that returns early leaks
 * how much of a guess was right, which is enough to reconstruct a signature
 * given patience.
 */
export function isValidPaymentSignature(
  config: RazorpayConfig,
  input: { orderId: string; paymentId: string; signature: string },
): boolean {
  const expected = createHmac('sha256', config.keySecret)
    .update(`${input.orderId}|${input.paymentId}`)
    .digest();

  let given: Buffer;
  try {
    given = Buffer.from(input.signature, 'hex');
  } catch {
    return false;
  }

  // timingSafeEqual throws on a length mismatch, which would itself leak.
  if (given.length !== expected.length) return false;
  return timingSafeEqual(expected, given);
}

/**
 * The secret Razorpay signs webhooks with — set in the Razorpay dashboard,
 * separate from the key secret. Null until webhooks are switched on.
 */
export function readRazorpayWebhookSecret(): string | null {
  return process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null;
}

/**
 * Whether a webhook really came from Razorpay: an HMAC of the exact bytes it
 * sent, so the body must be checked before anything parses and re-serialises it.
 */
export function isValidWebhookSignature(
  secret: string,
  rawBody: Buffer,
  signature: string,
): boolean {
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(signature, 'hex');
  if (given.length !== expected.length) return false;
  return timingSafeEqual(expected, given);
}

/**
 * The captured payment against a Razorpay order, if there is one.
 *
 * Asked of Razorpay directly, for orders whose payment we never heard about —
 * the browser lost its connection and the webhook did not arrive either.
 */
export async function findCapturedPayment(
  config: RazorpayConfig,
  razorpayOrderId: string,
): Promise<string | null> {
  const response = await fetch(
    `${RAZORPAY_API}/orders/${encodeURIComponent(razorpayOrderId)}/payments`,
    {
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`,
      },
      signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
    },
  );

  if (!response.ok) {
    throw new Error(`Razorpay refused the payment lookup (${response.status})`);
  }

  const body = (await response.json()) as { items?: Array<{ id?: unknown; status?: unknown }> };
  const captured = body.items?.find((item) => item.status === 'captured');
  return typeof captured?.id === 'string' ? captured.id : null;
}
