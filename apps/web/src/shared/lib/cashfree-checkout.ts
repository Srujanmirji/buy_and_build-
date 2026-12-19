import type { MembershipCheckout, PaymentIntent } from '@buybuild/contracts/types';
import { confirmOrderPayment } from '../api/orders.api';
import { ApiError } from '../api/problem';

/**
 * Opens Cashfree's checkout and reports how it ended.
 *
 * Loading the script on demand rather than in index.html: most visits never
 * reach checkout, and a payment SDK on every page is weight and a third-party
 * request nobody asked for. Cashfree publishes this script as an alternative
 * to its npm package (docs/payments/CASHFREE.md), so no dependency is added.
 *
 * Nothing here decides that a payment succeeded. The checkout only says it
 * finished; the server then asks Cashfree whether money actually moved.
 */
const CASHFREE_SCRIPT = 'https://sdk.cashfree.com/js/v3/cashfree.js';

interface CheckoutResult {
  error?: unknown;
  paymentDetails?: unknown;
  redirect?: unknown;
}

declare global {
  interface Window {
    Cashfree?: (options: { mode: 'production' | 'sandbox' }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget: '_modal';
      }) => Promise<CheckoutResult>;
      subscriptionsCheckout: (options: {
        subsSessionId: string;
        redirectTarget: '_self';
      }) => Promise<CheckoutResult>;
    };
  }
}

/**
 * - `finished`: the payment went through, as far as the popup knows.
 * - `closed`: the buyer closed the popup, or the payment failed.
 * - `redirected`: the popup could not open and the browser is leaving for
 *   Cashfree's own page.
 */
export type CheckoutOutcome = 'finished' | 'closed' | 'redirected';

/**
 * What we know about one order's payment once the popup is gone. 'unknown':
 * the popup was closed and no check reached Cashfree, so it may or may not be
 * paid.
 */
/** `unapplied`: money was taken but the order couldn't take it (cancelled first, say); it is being refunded. */
export type PaymentState = 'paid' | 'unpaid' | 'checking' | 'unknown' | 'unapplied';

/** Waits between tries at confirming a payment Cashfree already took. */
const CONFIRM_RETRY_DELAYS_MS = [1_000, 3_000, 9_000] as const;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let scriptPromise: Promise<void> | null = null;

function loadCashfree(): Promise<void> {
  if (window.Cashfree) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CASHFREE_SCRIPT}"]`);
    const script = existing ?? document.createElement('script');

    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener(
      'error',
      () => reject(new Error('Could not reach the payment provider. Check your connection.')),
      { once: true },
    );

    if (!existing) {
      script.async = true;
      script.src = CASHFREE_SCRIPT;
      document.head.append(script);
    }
  }).catch((error: unknown) => {
    // Let a later attempt retry rather than caching the failure forever.
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}

/**
 * Opens the payment in a popup over the checkout page and resolves when it
 * closes. A closed popup is an ordinary outcome, not an error to shout about —
 * people change their minds at the last step.
 */
export async function payWithCashfree(intent: PaymentIntent): Promise<CheckoutOutcome> {
  await loadCashfree();

  const Cashfree = window.Cashfree;
  if (!Cashfree) throw new Error('The payment window could not be opened. Please try again.');

  // The checkout must run in the mode the server opened the order in, or
  // Cashfree does not recognise the session.
  const result = await Cashfree({ mode: intent.isTestMode ? 'sandbox' : 'production' }).checkout({
    paymentSessionId: intent.paymentSessionId,
    redirectTarget: '_modal',
  });

  if (result.paymentDetails) return 'finished';
  if (result.redirect) return 'redirected';
  return 'closed';
}

/**
 * Opens Cashfree's subscription checkout, where the member approves the
 * monthly charge in their bank or UPI app.
 *
 * Like the payment popup, it proves nothing: the caller asks the server, which
 * asks Cashfree, how the membership stands. Cashfree sends the member on to the
 * site afterwards, so a page that comes back asks again on load.
 *
 * `_self` leaves our page for Cashfree's own: authorising a mandate switches to
 * a UPI app or the bank, which a popup cannot do reliably. (Cashfree's docs show
 * `_blank`; whether `_self` and `_modal` work for subscriptions is to be checked
 * in the sandbox, docs/payments/CASHFREE.md.)
 */
export async function subscribeWithCashfree(checkout: MembershipCheckout): Promise<void> {
  await loadCashfree();

  const Cashfree = window.Cashfree;
  if (!Cashfree) throw new Error('The payment window could not be opened. Please try again.');

  const result = await Cashfree({
    mode: checkout.isTestMode ? 'sandbox' : 'production',
  }).subscriptionsCheckout({
    subsSessionId: checkout.paymentSessionId,
    redirectTarget: '_self',
  });
  if (result?.error) throw new Error('The membership could not be set up. Nothing was charged.');
}

/**
 * Asks the server, which asks Cashfree, whether the payment went through.
 *
 * After a finished checkout the money has moved, so a failure is retried and
 * never reported as "no payment taken". After a closed popup, Cashfree having
 * no successful payment and none in progress (402) is the ordinary answer:
 * nothing was taken. Only that answer says so. A UPI request still awaiting
 * approval (409) is checked again, and like a check that never got an answer
 * leaves it unknown. A payment the order couldn't take (409 PAYMENT_UNAPPLIED)
 * is final: it is held for a refund, and asking again changes nothing.
 */
export async function confirmPaymentWithRetries(
  orderCode: string,
  outcome: CheckoutOutcome,
): Promise<PaymentState> {
  for (const delay of [0, ...CONFIRM_RETRY_DELAYS_MS]) {
    await wait(delay);
    try {
      const paid = await confirmOrderPayment({ orderCode });
      return paid.paymentStatus === 'paid' ? 'paid' : 'checking';
    } catch (error) {
      if (outcome === 'closed' && error instanceof ApiError && error.status === 402) {
        return 'unpaid';
      }
      if (error instanceof ApiError && error.code === 'PAYMENT_UNAPPLIED') return 'unapplied';
      // Tried again below; after the last try the webhook still records it.
    }
  }
  return outcome === 'closed' ? 'unknown' : 'checking';
}
