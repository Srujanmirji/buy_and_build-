import type { PaymentIntent } from '@buybuild/contracts/types';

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
