import type { PaymentIntent } from '@buybuild/contracts/types';

/**
 * Opens Razorpay's checkout and reports what it says.
 *
 * Loading the script on demand rather than in index.html: most visits never
 * reach checkout, and a payment SDK on every page is weight and a third-party
 * request nobody asked for.
 *
 * Nothing here decides that a payment succeeded. Razorpay hands back three
 * values and the server checks their signature — this only carries them.
 */
const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export interface RazorpayResult {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

let scriptPromise: Promise<void> | null = null;

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_SCRIPT}"]`);
    const script = existing ?? document.createElement('script');

    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener(
      'error',
      () => reject(new Error('Could not reach the payment provider. Check your connection.')),
      { once: true },
    );

    if (!existing) {
      script.async = true;
      script.src = RAZORPAY_SCRIPT;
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
 * Resolves with what Razorpay returned, or rejects if the customer closed the
 * window. A dismissed payment is an ordinary outcome, not an error to shout
 * about — people change their minds at the last step.
 */
export async function payWithRazorpay(
  intent: PaymentIntent,
  customer: { name: string; phone: string },
): Promise<RazorpayResult> {
  await loadRazorpay();

  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error('The payment window could not be opened. Please try again.');

  return new Promise<RazorpayResult>((resolve, reject) => {
    const checkout = new Razorpay({
      amount: intent.amountPaise,
      currency: 'INR',
      description: `Order ${intent.orderCode}`,
      handler: (response: Record<string, string>) =>
        resolve({
          razorpayOrderId: response.razorpay_order_id ?? '',
          razorpayPaymentId: response.razorpay_payment_id ?? '',
          razorpaySignature: response.razorpay_signature ?? '',
        }),
      key: intent.razorpayKeyId,
      modal: {
        ondismiss: () => reject(new Error('PAYMENT_DISMISSED')),
      },
      name: 'Buy N Build',
      order_id: intent.razorpayOrderId,
      prefill: { contact: customer.phone, name: customer.name },
      theme: { color: '#FF6E42' },
    });

    checkout.open();
  });
}

/** A customer closing the payment window is not a failure worth reporting. */
export function isDismissed(error: unknown): boolean {
  return error instanceof Error && error.message === 'PAYMENT_DISMISSED';
}
