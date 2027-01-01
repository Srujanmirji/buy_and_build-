import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import type { MaterialEnquiryListResult } from '@buybuild/contracts/types';
import { names } from './EnquireDialog';

/** What came of a send, with the names that were on screen when it was pressed. */
export interface SentList {
  result: MaterialEnquiryListResult;
  shopNames: Map<string, string>;
  productNames: Map<string, string>;
}

interface EnquirySentProps {
  sent: SentList;
  /** Products still on the list. */
  remaining: number;
  onBack: () => void;
}

export function EnquirySent({
  sent: { result, shopNames, productNames },
  remaining,
  onBack,
}: EnquirySentProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The form and its Send button are gone: start the reader at the result.
  useEffect(() => heading.current?.focus(), []);

  const called = (codes: readonly string[]) =>
    names(codes.map((code) => productNames.get(code) ?? code));
  const isSent = result.shops.some((shop) => shop.sent.length > 0);

  return (
    <div className="space-y-4">
      <h1 ref={heading} tabIndex={-1} className="font-heading text-2xl font-black text-slate-900">
        {isSent ? 'Sent' : 'Nothing new was sent'}
      </h1>
      <ul className="space-y-3">
        {result.shops.map((shop) => (
          <li
            key={shop.sellerId}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-800"
          >
            {shop.sent.length > 0 && (
              <p>
                <strong>{shop.businessName}</strong> has your name and number, and will call you
                with a price for {called(shop.sent)}.
              </p>
            )}
            {shop.alreadyAsked.length > 0 && (
              <p className={shop.sent.length > 0 ? 'mt-1' : undefined}>
                {shop.sent.length === 0 && <strong className="block">{shop.businessName}</strong>}
                You asked about {shop.alreadyAsked.length} of these in the last 7 days.
              </p>
            )}
            {shop.sent.length === 0 && shop.alreadyAsked.length === 0 && (
              <p>
                <strong>{shop.businessName}</strong> sells nothing on your list.
              </p>
            )}
          </li>
        ))}
      </ul>
      {result.unavailable.map((id) => (
        <p key={id} className="text-sm font-semibold text-slate-700">
          {shopNames.get(id) ?? 'One shop'} can't take this enquiry.
        </p>
      ))}
      {result.soldByNone.length > 0 && (
        <p className="text-sm font-semibold text-slate-700">
          {/* A shop that could not take it may well sell these. */}
          {result.unavailable.length > 0 ? 'Not sent to any shop' : 'Nobody you picked sells'}:{' '}
          {called(result.soldByNone)}.
        </p>
      )}
      {remaining > 0 ? (
        <>
          <p className="text-sm font-semibold text-slate-700">
            {remaining} {remaining === 1 ? 'product is' : 'products are'} still on your list.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 cursor-pointer"
          >
            Back to your list
          </button>
        </>
      ) : (
        <Link
          to="/materials"
          className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline"
        >
          Browse materials
        </Link>
      )}
    </div>
  );
}
