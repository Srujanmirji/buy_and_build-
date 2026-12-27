import type { Order } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import type { BadgeProps } from '../ui/Badge.tsx';

/**
 * What each order status means to the person who placed it.
 *
 * The order screen used to print the raw value — "dispatched" — and title
 * every order "Order placed", including ones that had been delivered.
 */
export const ORDER_STATUS: Record<Order['status'], string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  dispatched: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_STATUS: Record<Order['paymentStatus'], string> = {
  unpaid: 'Not paid yet',
  pending: 'Payment in progress',
  paid: 'Paid',
  failed: 'Payment failed',
  refunded: 'Refunded',
};

/**
 * One line for a list row: where the order is, and the money only when it
 * needs attention. "On the way, paid" says nothing "On the way" does not.
 */
export function orderStatusLine(
  order: Pick<Order, 'status' | 'paymentStatus' | 'refundedPaise'>,
): string {
  const status = ORDER_STATUS[order.status];
  if (order.paymentStatus !== 'paid')
    return `${status}, ${PAYMENT_STATUS[order.paymentStatus].toLowerCase()}`;
  // A partial refund leaves it paid: money came back, which is worth a line.
  const refunded = order.refundedPaise ?? 0;
  return refunded > 0 ? `${status}, ${formatINR(refunded)} refunded` : status;
}

/**
 * The payment on the order screen, with what went back when a refund left it
 * paid. Servers before refunds were shown send no amount: read as none.
 */
export function paymentLine(order: Pick<Order, 'paymentStatus' | 'refundedPaise'>): string {
  const refunded = order.refundedPaise ?? 0;
  return order.paymentStatus === 'paid' && refunded > 0
    ? `Paid, ${formatINR(refunded)} refunded`
    : PAYMENT_STATUS[order.paymentStatus];
}

/** "UltraTech Cement 50kg + 2 more" — enough to recognise an order by. */
export function orderItemsLine(order: Pick<Order, 'items'>): string {
  const [first, ...rest] = order.items;
  if (first === undefined) return 'No items';
  return rest.length === 0 ? first.name : `${first.name} + ${rest.length} more`;
}

/** Newest first, whatever order the server sent. A copy — the cached list is not sorted in place. */
export function newestFirst<T extends Pick<Order, 'placedAt'>>(orders: readonly T[]): T[] {
  return [...orders].sort((a, b) => Date.parse(b.placedAt) - Date.parse(a.placedAt));
}

/**
 * The six digits the driver asks for, only while the goods are on their way.
 *
 * Before dispatch there is nothing to read out, and after delivery the code is
 * spent — showing it then only invites someone to read it to the wrong person.
 */
export function deliveryCodeToShow(
  order: Pick<Order, 'status'> & { deliveryCode?: string | null },
): string | null {
  return order.status === 'dispatched' ? (order.deliveryCode ?? null) : null;
}

/** "4 8 2 1 9 3", so VoiceOver and TalkBack read digits, not one large number. */
export function spokenDigits(code: string): string {
  return code.split('').join(' ');
}

/**
 * Whether the buyer can still cancel. The server says the same and re-checks
 * with Cashfree, so a payment going through meanwhile is refused, not lost.
 */
export function canCancel(order: Pick<Order, 'status' | 'paymentStatus'>): boolean {
  return (
    order.status === 'placed' &&
    (order.paymentStatus === 'unpaid' || order.paymentStatus === 'pending')
  );
}

/** Waiting to be paid is the tint, on the way is solid, delivered is green, over is grey. */
export function orderTone({
  status,
  paymentStatus,
}: Pick<Order, 'status' | 'paymentStatus'>): BadgeProps['tone'] {
  if (status === 'cancelled') return 'neutral';
  if (paymentStatus === 'failed') return 'danger';
  if (status === 'dispatched') return 'solid';
  return status === 'delivered' ? 'good' : 'tint';
}

export const ORDER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'way', label: 'On the way' },
  { id: 'pay', label: 'To pay' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

export type OrderFilter = (typeof ORDER_FILTERS)[number]['id'];

/** The filter lives in the URL, where anything can be typed. */
export const asOrderFilter = (value: string | undefined): OrderFilter =>
  ORDER_FILTERS.find(({ id }) => id === value)?.id ?? 'all';

const MATCHES: Record<OrderFilter, (order: Pick<Order, 'status' | 'paymentStatus'>) => boolean> = {
  all: () => true,
  way: ({ status }) => status === 'dispatched',
  pay: ({ status, paymentStatus }) =>
    status !== 'cancelled' && (paymentStatus === 'unpaid' || paymentStatus === 'failed'),
  delivered: ({ status }) => status === 'delivered',
  cancelled: ({ status }) => status === 'cancelled',
};

/** Orders still coming, then the ones that are over, each newest first. */
export function orderSections<T extends Pick<Order, 'placedAt' | 'status' | 'paymentStatus'>>(
  orders: readonly T[],
  filter: OrderFilter,
): { title: string; data: T[] }[] {
  const shown = newestFirst(orders).filter(MATCHES[filter]);
  const isOver = ({ status }: T) => status === 'delivered' || status === 'cancelled';
  return [
    { title: 'Now', data: shown.filter((order) => !isOver(order)) },
    { title: 'Earlier', data: shown.filter(isOver) },
  ].filter(({ data }) => data.length > 0);
}

/** The orders whose number, shop or materials hold the words typed over the list. */
export function matchingOrders<T extends Pick<Order, 'orderCode' | 'sellerName' | 'items'>>(
  orders: readonly T[],
  words: string,
): T[] {
  const wanted = words.trim().toLowerCase();
  return orders.filter(({ orderCode, sellerName, items }) =>
    [orderCode, sellerName ?? '', ...items.map((item) => item.name)].some((each) =>
      each.toLowerCase().includes(wanted),
    ),
  );
}

const STAGES = ['placed', 'confirmed', 'dispatched', 'delivered'] as const;
const STAGE_WORDS = {
  placed: 'You ordered',
  confirmed: 'The shop said yes',
  dispatched: 'On the way',
  delivered: 'Delivered',
};

/** The steps to delivery and how far it has come. Only the first and last have a date to show. */
export function orderSteps(
  order: Pick<Order, 'status' | 'placedAt' | 'deliveredAt'>,
): { title: string; at: string | null; isDone: boolean }[] {
  if (order.status === 'cancelled') return [];
  const reached = STAGES.indexOf(order.status);
  return STAGES.map((stage, index) => ({
    title: STAGE_WORDS[stage],
    at:
      stage === 'placed'
        ? order.placedAt
        : stage === 'delivered' && index <= reached
          ? (order.deliveredAt ?? null)
          : null,
    isDone: index <= reached,
  }));
}
