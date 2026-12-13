/**
 * The rules for money Cashfree took that no order can take. Plain functions,
 * so each case is tested without a database.
 */

export type UnappliedReason =
  'order_cancelled' | 'earlier_attempt' | 'amount_mismatch' | 'second_payment';

/** What the order says, read where the payment points. */
export interface OrderForPayment {
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  paymentStatus: string;
  status: string;
  totalPaise: number;
}

/**
 * Why a successful payment can't be applied to its order, or null when it
 * can: it is the order's own payment reported again, or the order can still
 * take it.
 *
 * A cancelled order comes first, whatever the attempt or amount: it can take
 * nothing, and that is what the buyer is told.
 */
export function unappliedReason(
  order: OrderForPayment,
  payment: { amountPaise: number; paymentId: string },
  paidOn: string,
): UnappliedReason | null {
  if (order.gatewayPaymentId === payment.paymentId) return null;
  if (order.status === 'cancelled') return 'order_cancelled';
  if (order.gatewayOrderId !== paidOn) return 'earlier_attempt';
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') return 'second_payment';
  if (payment.amountPaise !== order.totalPaise) return 'amount_mismatch';
  return null;
}

/** Each "Pay" opens `<order code>-<6 hex>` at Cashfree (orders.service.ts startPayment). */
const ATTEMPT = /^(.+)-[0-9a-f]{6}$/;

/** The order a Cashfree order was opened for, from its id, or null when it isn't one of ours. */
export function orderCodeOf(gatewayOrderId: string): string | null {
  return ATTEMPT.exec(gatewayOrderId)?.[1] ?? null;
}

/** Cashfree takes 3–40 letters and digits; the payment's own id is cut to fit. */
const PAYMENT_ID_PART = 30;

/**
 * Our id for a refund attempt. Cashfree refuses an id it has seen, so each
 * attempt has its own, and the same attempt always names the same refund.
 */
export function refundIdFor(paymentId: string, attempt: number): string {
  return `rfu${paymentId.replace(/[^A-Za-z0-9]/g, '').slice(0, PAYMENT_ID_PART)}a${attempt}`;
}
