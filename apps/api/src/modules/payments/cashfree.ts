import { createHmac, timingSafeEqual } from 'node:crypto';
import { timed } from '../../platform/observability/outbound.js';

/**
 * Cashfree Payment Gateway, without the SDK.
 *
 * Opening an order and asking about its payments are authenticated HTTP
 * calls, and checking a webhook is an HMAC. A dependency for that is
 * supply-chain surface bought with nothing. What each call expects is written
 * down, with its sources, in docs/payments/CASHFREE.md.
 *
 * The client secret signs webhooks as well as authenticating our calls, so
 * anything holding it can forge a settled order. It never reaches the browser:
 * the browser only ever sees a payment session id.
 */
const BASE_URL = {
  production: 'https://api.cashfree.com/pg',
  sandbox: 'https://sandbox.cashfree.com/pg',
} as const;

/** Cashfree versions its API by date; this is the version the code was written against. */
const API_VERSION = '2026-01-01';

/** A Cashfree call that hangs must not hold a request, or the reconciler, forever. */
const CASHFREE_TIMEOUT_MS = 10_000;

export type CashfreeMode = keyof typeof BASE_URL;

export interface CashfreeConfig {
  clientId: string;
  clientSecret: string;
  mode: CashfreeMode;
  /** The website, for Cashfree to send a buyer back to. Unset, it sends them nowhere. */
  siteOrigin?: string;
}

/** Unset means sandbox; anything else that is not one of the two is a typo. */
function readMode(): CashfreeMode | null {
  const value = process.env.CASHFREE_ENV?.trim().toLowerCase() || 'sandbox';
  return value === 'production' || value === 'sandbox' ? value : null;
}

/**
 * Why keys that are set are not being used, or null if they are (or none are
 * set at all, which is simply "not switched on"). Said once at startup, so a
 * deploy that switched payments off by mistake shows it in the logs.
 */
export function cashfreeSetupProblem(): string | null {
  if (!process.env.CASHFREE_CLIENT_ID?.trim() || !process.env.CASHFREE_CLIENT_SECRET?.trim()) {
    return null;
  }
  const mode = readMode();
  if (!mode) return 'CASHFREE_ENV must be "sandbox" or "production"';
  // A sandbox payment is signed and confirmed like a real one. On the live
  // server it would mark a real order paid with test money, and the seller
  // would deliver it.
  if (mode === 'sandbox' && process.env.NODE_ENV === 'production') {
    return 'sandbox keys are refused on the live server; set CASHFREE_ENV=production';
  }
  return null;
}

/** The site's https origin, or nothing: Cashfree needs an https return URL. */
function readSiteOrigin(): string | undefined {
  try {
    const url = new URL(process.env.WEB_ORIGIN?.trim() ?? '');
    return url.protocol === 'https:' ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reads the keys, or nothing.
 *
 * Returns null rather than throwing when unset: the merchant account may not be
 * approved yet, and the rest of the app has to keep working meanwhile.
 * Checkout falls back to paying on delivery.
 *
 * Also null when the keys are set wrongly (`cashfreeSetupProblem`): a misspelt
 * mode, or sandbox keys on the live server. Switched off is safe; guessing
 * which money is meant is not.
 */
export function readCashfreeConfig(): CashfreeConfig | null {
  const clientId = process.env.CASHFREE_CLIENT_ID?.trim();
  const clientSecret = process.env.CASHFREE_CLIENT_SECRET?.trim();
  const mode = readMode();
  if (!clientId || !clientSecret || !mode || cashfreeSetupProblem()) return null;

  return { clientId, clientSecret, mode, siteOrigin: readSiteOrigin() };
}

/** Cashfree takes rupees with up to two decimals; we keep paise everywhere else. */
export function toRupees(paise: number): number {
  return paise / 100;
}

/** Back to whole paise. Rounded, because 10.15 * 100 is not exactly 1015 in floating point. */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export interface CashfreeOrder {
  orderId: string;
  paymentSessionId: string;
  /** ACTIVE, PAID, EXPIRED, TERMINATED or TERMINATION_REQUESTED. */
  status: string;
}

export interface CashfreePayment {
  amountPaise: number;
  paymentId: string;
}

/**
 * Cashfree answered, and said no. Carries the HTTP status, because a refused
 * refund (4xx) is settled as failed while a timeout or a 5xx leaves it for the
 * reconciler: the refund may have been made.
 */
export class CashfreeError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'CashfreeError';
  }
}

export async function call(config: CashfreeConfig, path: string, init: RequestInit = {}) {
  const response = await timed('cashfree', () =>
    fetch(`${BASE_URL[config.mode]}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': API_VERSION,
        'x-client-id': config.clientId,
        'x-client-secret': config.clientSecret,
      },
      signal: AbortSignal.timeout(CASHFREE_TIMEOUT_MS),
    }),
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new CashfreeError(
      response.status,
      `Cashfree refused ${path} (${response.status}): ${detail.slice(0, 200)}`,
    );
  }
  return (await response.json()) as unknown;
}

function toOrder(body: unknown): CashfreeOrder {
  const order = body as {
    order_id?: unknown;
    order_status?: unknown;
    payment_session_id?: unknown;
  };
  if (typeof order.order_id !== 'string' || typeof order.order_status !== 'string') {
    throw new Error('Cashfree answered with an order it did not describe');
  }
  return {
    orderId: order.order_id,
    paymentSessionId: typeof order.payment_session_id === 'string' ? order.payment_session_id : '',
    status: order.order_status,
  };
}

/**
 * Opens the Cashfree order the checkout will collect against.
 *
 * The amount comes from our own order row, never from the browser — the same
 * rule the catalogue pricing follows, and for the same reason. `orderId` must
 * be new: Cashfree refuses one it has seen before.
 */
export async function createCashfreeOrder(
  config: CashfreeConfig,
  input: {
    amountPaise: number;
    /** Letters and digits only, 3 to 50 of them. */
    customerId: string;
    /** Ten digits. */
    customerPhone: string;
    /** After this nobody can pay against it, and Cashfree marks it EXPIRED. */
    expiresAt: Date;
    orderId: string;
    orderNote: string;
    /** Where Cashfree sends a buyer whose payment left our page. */
    returnUrl?: string;
  },
): Promise<CashfreeOrder> {
  return toOrder(
    await call(config, '/orders', {
      body: JSON.stringify({
        customer_details: { customer_id: input.customerId, customer_phone: input.customerPhone },
        order_amount: toRupees(input.amountPaise),
        order_currency: 'INR',
        order_expiry_time: input.expiresAt.toISOString(),
        order_id: input.orderId,
        order_note: input.orderNote,
        ...(input.returnUrl ? { order_meta: { return_url: input.returnUrl } } : {}),
      }),
      method: 'POST',
    }),
  );
}

/** An order Cashfree already has, with a session the checkout can open again. */
export async function getCashfreeOrder(
  config: CashfreeConfig,
  orderId: string,
): Promise<CashfreeOrder> {
  return toOrder(await call(config, `/orders/${encodeURIComponent(orderId)}`));
}

/**
 * Asks Cashfree to end an order so nothing more can be paid against it.
 *
 * The answer is TERMINATED when it is over, or TERMINATION_REQUESTED while
 * Cashfree is still working on it; a payment already succeeding can stop it
 * terminating at all. Only TERMINATED is final, so callers read the status.
 */
export async function terminateCashfreeOrder(
  config: CashfreeConfig,
  orderId: string,
): Promise<CashfreeOrder> {
  return toOrder(
    await call(config, `/orders/${encodeURIComponent(orderId)}`, {
      body: JSON.stringify({ order_status: 'TERMINATED' }),
      method: 'PATCH',
    }),
  );
}

/** Payment attempts that ended and moved no money. Any other status may still. */
const ENDED_UNPAID = new Set(['FAILED', 'USER_DROPPED', 'VOID', 'CANCELLED']);

/**
 * What Cashfree has against an order: the successful payment if there is one,
 * and whether another attempt could still become one.
 *
 * A UPI request the buyer has not approved yet is PENDING, and one the bank has
 * not acknowledged is NOT_ATTEMPTED; neither is final. A status not listed above
 * counts as in progress too, so a new one Cashfree adds is never read as unpaid.
 */
export async function lookUpPayments(
  config: CashfreeConfig,
  orderId: string,
): Promise<{ payment: CashfreePayment | null; isInProgress: boolean }> {
  const body = await call(config, `/orders/${encodeURIComponent(orderId)}/payments`);
  if (!Array.isArray(body)) throw new Error('Cashfree answered a payment lookup with no list');

  let isInProgress = false;
  for (const item of body as Array<Record<string, unknown>>) {
    const id = item.cf_payment_id;
    if (
      item.payment_status === 'SUCCESS' &&
      (typeof id === 'string' || typeof id === 'number') &&
      typeof item.payment_amount === 'number'
    ) {
      return {
        payment: { amountPaise: toPaise(item.payment_amount), paymentId: String(id) },
        isInProgress: false,
      };
    }
    if (!ENDED_UNPAID.has(String(item.payment_status))) isInProgress = true;
  }
  return { payment: null, isInProgress };
}

/**
 * The successful payment against a Cashfree order, if there is one.
 *
 * This is how the reconciler finds payments whose webhook never arrived.
 */
export async function findSuccessfulPayment(
  config: CashfreeConfig,
  orderId: string,
): Promise<CashfreePayment | null> {
  return (await lookUpPayments(config, orderId)).payment;
}

/** Where a refund stands, in our words. */
export type RefundState = 'pending' | 'succeeded' | 'failed';

/** One order or refund a reconciliation run could not ask Cashfree about, for the log. */
export type ReconcileFailure = { error: unknown; id: string };

export interface CashfreeRefund {
  /** Cashfree's own id for it, for finding it in the dashboard. */
  cfRefundId: string | null;
  /** Cashfree's words on why, when it failed. */
  description: string | null;
  /** Ours, the id the refund was opened with. */
  refundId: string;
  state: RefundState;
}

/**
 * SUCCESS is money back with the buyer; CANCELLED and REJECTED are final
 * refusals. PENDING, PENDING_APPROVAL and ONHOLD are all still in flight.
 */
function toRefundState(status: unknown): RefundState {
  if (status === 'SUCCESS') return 'succeeded';
  if (status === 'CANCELLED' || status === 'REJECTED') return 'failed';
  return 'pending';
}

function toRefund(body: unknown): CashfreeRefund {
  const refund = body as {
    cf_refund_id?: unknown;
    refund_id?: unknown;
    refund_status?: unknown;
    status_description?: unknown;
  };
  if (typeof refund?.refund_id !== 'string') {
    throw new Error('Cashfree answered with a refund it did not describe');
  }
  const cfId = refund.cf_refund_id;
  return {
    cfRefundId: typeof cfId === 'string' || typeof cfId === 'number' ? String(cfId) : null,
    description: typeof refund.status_description === 'string' ? refund.status_description : null,
    refundId: refund.refund_id,
    state: toRefundState(refund.refund_status),
  };
}

/**
 * Asks Cashfree to give money back on an order it collected.
 *
 * `refundId` is ours and Cashfree refuses one it has seen (409), so retrying
 * the same refund can never pay it out twice. The amount is at most what was
 * paid; Cashfree checks that too, and we check it first.
 */
export async function createCashfreeRefund(
  config: CashfreeConfig,
  input: { amountPaise: number; note: string; orderId: string; refundId: string },
): Promise<CashfreeRefund> {
  return toRefund(
    await call(config, `/orders/${encodeURIComponent(input.orderId)}/refunds`, {
      body: JSON.stringify({
        refund_amount: toRupees(input.amountPaise),
        refund_id: input.refundId,
        refund_note: input.note,
      }),
      method: 'POST',
    }),
  );
}

/** A refund Cashfree already has, as it stands now. */
export async function getCashfreeRefund(
  config: CashfreeConfig,
  orderId: string,
  refundId: string,
): Promise<CashfreeRefund> {
  return toRefund(
    await call(
      config,
      `/orders/${encodeURIComponent(orderId)}/refunds/${encodeURIComponent(refundId)}`,
    ),
  );
}

/**
 * A refund a verified webhook reports, or null for anything else.
 *
 * Cashfree sends REFUND_STATUS_WEBHOOK only once a refund is settled one way
 * or the other — never while it is in progress.
 */
export function refundUpdateIn(event: unknown): CashfreeRefund | null {
  const body = event as { data?: { refund?: unknown }; type?: unknown } | null;
  if (body?.type !== 'REFUND_STATUS_WEBHOOK') return null;
  try {
    return toRefund(body.data?.refund);
  } catch {
    return null;
  }
}

/**
 * Whether a webhook really came from Cashfree.
 *
 * Cashfree signs the timestamp header followed by the exact bytes of the body,
 * with the client secret, and sends the HMAC base64-encoded. The body must be
 * checked before anything parses it: re-serialising turns 170.00 into 170 and
 * the signature no longer matches.
 *
 * Compared in constant time, so a guess cannot be refined byte by byte.
 */
export function isValidWebhookSignature(
  clientSecret: string,
  input: { rawBody: Buffer; signature: string; timestamp: string },
): boolean {
  if (!input.timestamp || !input.signature) return false;

  const expected = createHmac('sha256', clientSecret)
    .update(input.timestamp)
    .update(input.rawBody)
    .digest();
  const given = Buffer.from(input.signature, 'base64');

  // timingSafeEqual throws on a length mismatch, which would itself leak.
  if (given.length !== expected.length) return false;
  return timingSafeEqual(expected, given);
}

/** A payment a verified webhook reports as successful, or null for anything else. */
export function successfulPaymentIn(
  event: unknown,
): (CashfreePayment & { orderId: string }) | null {
  const body = event as {
    data?: {
      order?: { order_id?: unknown };
      payment?: { cf_payment_id?: unknown; payment_amount?: unknown; payment_status?: unknown };
    };
    type?: unknown;
  };
  if (body?.type !== 'PAYMENT_SUCCESS_WEBHOOK') return null;

  const orderId = body.data?.order?.order_id;
  const payment = body.data?.payment;
  const id = payment?.cf_payment_id;
  if (
    typeof orderId !== 'string' ||
    payment?.payment_status !== 'SUCCESS' ||
    (typeof id !== 'string' && typeof id !== 'number') ||
    typeof payment.payment_amount !== 'number'
  ) {
    return null;
  }
  return { amountPaise: toPaise(payment.payment_amount), orderId, paymentId: String(id) };
}
