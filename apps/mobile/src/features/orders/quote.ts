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

/** One seller's delivery, said under that seller at checkout. */
export function deliveryLine(state: QuoteState): string {
  switch (state.kind) {
    case 'quoted':
      // ₹0 is the server's answer, shown as it is: never "Free".
      return `Delivery ${formatINR(state.quote.deliveryPaise)}`;
    case 'refused':
      return refusalNote(state.code, state.message);
    case 'idle':
      return 'Delivery: enter your pincode';
    case 'failed':
      return 'Delivery shown before you pay';
    default:
      return PENDING_DELIVERY[state.kind];
  }
}

/** One seller's part of the basket at checkout: this app's estimate, and the server's quote for it. */
export interface SellerQuote {
  estimate: { sellerName: string; subtotalPaise: number; gstPaise: number; totalPaise: number };
  state: QuoteState;
}

/**
 * The summary for a basket that becomes one order per seller.
 *
 * One seller reads exactly as before. Several get a row each and one total,
 * which is the server's only once every seller has been quoted. One seller
 * refused blocks the basket, as on the website: placing the others anyway
 * would leave the buyer with half of what they meant to order.
 */
export function basketSummary(
  sellers: readonly SellerQuote[],
): { rows: SummaryRow[]; note: string | null; canPlace: boolean } {
  const [only] = sellers;
  if (sellers.length === 1 && only) return checkoutSummary(only.state, only.estimate);

  const isAllQuoted = sellers.every(({ state }) => state.kind === 'quoted');
  // The server's figures only once every seller has one, so the rows always
  // add up to the total under them, as on the website.
  const rows: SummaryRow[] = sellers.map(({ estimate, state }) => ({
    label: estimate.sellerName,
    value:
      isAllQuoted && state.kind === 'quoted'
        ? formatINR(state.quote.totalPaise)
        : state.kind === 'refused'
          ? 'Can’t deliver here'
          : `${formatINR(estimate.totalPaise)} before delivery`,
  }));
  const total = sellers.reduce(
    (sum, { estimate, state }) => sum + (isAllQuoted && state.kind === 'quoted' ? state.quote.totalPaise : estimate.totalPaise),
    0,
  );
  rows.push({
    label: isAllQuoted ? `Total, ${sellers.length} orders` : `Total before delivery, ${sellers.length} orders`,
    value: formatINR(total),
    isStrong: true,
  });

  const refused = sellers.find(({ state }) => state.kind === 'refused');
  if (refused) {
    return {
      rows,
      note: `${refused.estimate.sellerName} can’t deliver this order. Remove their items or change the pincode.`,
      canPlace: false,
    };
  }
  const isAnyFailed = sellers.some(({ state }) => state.kind === 'failed');
  // Unlike one seller, several placed one after another could see the first
  // order through and the next refused: wait for every answer first.
  const isAnyLoading = sellers.some(({ state }) => state.kind === 'loading');
  return {
    rows,
    note: isAnyLoading
      ? 'Working out delivery for every seller…'
      : isAnyFailed
        ? 'Couldn’t work out delivery for every seller. It will be shown before you pay.'
        : null,
    canPlace: !isAnyLoading,
  };
}
