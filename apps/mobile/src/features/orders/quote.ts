import type { OrderQuote } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';

/**
 * What checkout knows about delivery for the basket and pincode on screen.
 * Pure, so every state is tested without a phone.
 *
 * Only a refusal blocks ordering: a failed or missing quote does not, because
 * placing the order prices it again on the server and the next screen shows it.
 */
export type QuoteState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'signed_out' }
  | { kind: 'failed' }
  | { kind: 'refused'; code: string | undefined; message: string }
  | { kind: 'quoted'; quote: OrderQuote };

/** The app's ApiError, by shape: this file is imported by tests that can't load the API client. */
interface Failure {
  status?: unknown;
  code?: unknown;
  message?: unknown;
}

export function quoteFailure(error: unknown): QuoteState {
  const failure = (typeof error === 'object' && error !== null ? error : {}) as Failure;
  if (failure.status === 401) return { kind: 'signed_out' };
  if (failure.status === 409) {
    return {
      kind: 'refused',
      code: typeof failure.code === 'string' ? failure.code : undefined,
      message: typeof failure.message === 'string' ? failure.message : 'This basket can’t be delivered here.',
    };
  }
  return { kind: 'failed' };
}

/**
 * The state from what checkout has. The error is read before the data: a
 * refetch that fails keeps the last good answer, and a newer refusal must win.
 * No items to quote is "failed" once the catalogue has loaded: no request is
 * on its way, so it must not read as working.
 */
export function quoteStateOf(input: {
  isPincodeValid: boolean;
  isSignedIn: boolean;
  itemCount: number;
  isCatalogueLoading: boolean;
  data: OrderQuote | undefined;
  error: unknown;
}): QuoteState {
  if (!input.isPincodeValid) return { kind: 'idle' };
  if (!input.isSignedIn) return { kind: 'signed_out' };
  if (input.itemCount === 0) return input.isCatalogueLoading ? { kind: 'loading' } : { kind: 'failed' };
  if (input.error) return quoteFailure(input.error);
  if (input.data) return { kind: 'quoted', quote: input.data };
  return { kind: 'loading' };
}

const PENDING_DELIVERY: Record<Exclude<QuoteState['kind'], 'quoted' | 'refused'>, string> = {
  idle: 'Enter your pincode',
  loading: 'Working out delivery…',
  signed_out: 'Sign in to see delivery',
  failed: 'Shown before you pay',
};

function refusalNote(code: string | undefined, message: string): string {
  if (code === 'MIXED_SELLERS') return 'These items come from different sellers. Remove items so one seller remains.';
  // The same words submit uses for this answer.
  if (code === 'PINCODE_NOT_SERVICEABLE') return `${message} Try a different pincode.`;
  return `${message} Remove these items or change the pincode.`;
}

export interface SummaryRow {
  label: string;
  value: string;
  isStrong?: boolean;
}

export function checkoutSummary(
  state: QuoteState,
  estimate: { subtotalPaise: number; gstPaise: number; totalPaise: number },
): { rows: SummaryRow[]; note: string | null; canPlace: boolean } {
  if (state.kind === 'quoted') {
    const { quote } = state;
    return {
      rows: [
        { label: 'Subtotal', value: formatINR(quote.subtotalPaise) },
        { label: 'GST', value: formatINR(quote.gstPaise) },
        // ₹0 is the server's answer, shown as it is: never "Free".
        { label: 'Delivery', value: formatINR(quote.deliveryPaise) },
        { label: 'Total', value: formatINR(quote.totalPaise), isStrong: true },
      ],
      note: null,
      canPlace: true,
    };
  }

  const rows: SummaryRow[] = [
    { label: 'Subtotal', value: formatINR(estimate.subtotalPaise) },
    { label: 'GST', value: formatINR(estimate.gstPaise) },
    { label: 'Delivery', value: state.kind === 'refused' ? 'Not available' : PENDING_DELIVERY[state.kind] },
    { label: 'Total before delivery', value: formatINR(estimate.totalPaise), isStrong: true },
  ];
  if (state.kind === 'refused') return { rows, note: refusalNote(state.code, state.message), canPlace: false };
  return {
    rows,
    note: state.kind === 'failed' ? 'Couldn’t work out delivery. It will be shown before you pay.' : null,
    canPlace: true,
  };
}
