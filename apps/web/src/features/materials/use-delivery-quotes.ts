import { useEffect, useRef, useState } from 'react';
import type { OrderQuote, OrderQuoteRequest } from '@buybuild/contracts/types';
import { quoteOrder } from '../../shared/api/orders.api';
import { ApiError } from '../../shared/api/problem';
import type { SellerGroup } from './pricing';

const PINCODE = /^[1-9][0-9]{5}$/;

/** What checkout knows about one seller's delivery. Absent: no valid pincode yet. */
export type DeliveryQuote =
  | { kind: 'loading' }
  | { kind: 'signed_out' }
  | { kind: 'failed' }
  | { kind: 'refused'; message: string }
  | { kind: 'quoted'; quote: OrderQuote };

function failureOf(error: unknown): DeliveryQuote {
  if (error instanceof ApiError && error.status === 401) return { kind: 'signed_out' };
  if (error instanceof ApiError && error.status === 409) return { kind: 'refused', message: error.message };
  // A dropped connection or a server fault: placing the order still prices it.
  return { kind: 'failed' };
}

/**
 * Quotes each seller's order as it would be placed, once the pincode is valid.
 *
 * Every answer is kept under the exact request it answers, and the page only
 * reads the request it would send now. A slow answer for an old pincode or
 * quantity lands under its own key and is never shown, so there is nothing to
 * cancel. A request is sent once; change the pincode or basket to ask again.
 * Effects don't run on the server, so nothing is quoted there.
 */
export function useDeliveryQuotes(groups: SellerGroup[], pincode: string): (DeliveryQuote | undefined)[] {
  const deliveryPincode = pincode.trim();
  const keys = PINCODE.test(deliveryPincode)
    ? groups.map((group) =>
        JSON.stringify({
          items: group.lines.map((line) => ({ offerId: line.offerId, quantity: line.quantity })),
          deliveryPincode,
        } satisfies OrderQuoteRequest),
      )
    : [];
  const [answers, setAnswers] = useState<Record<string, DeliveryQuote>>({});
  const asked = useRef(new Set<string>());
  const allKeys = JSON.stringify(keys);

  useEffect(() => {
    for (const key of JSON.parse(allKeys) as string[]) {
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      const settle = (answer: DeliveryQuote) => setAnswers((previous) => ({ ...previous, [key]: answer }));
      quoteOrder(JSON.parse(key) as OrderQuoteRequest).then(
        (quote) => settle({ kind: 'quoted', quote }),
        (error: unknown) => settle(failureOf(error)),
      );
    }
  }, [allKeys]);

  return groups.map((_, index) => {
    const key = keys[index];
    return key === undefined ? undefined : (answers[key] ?? { kind: 'loading' });
  });
}
