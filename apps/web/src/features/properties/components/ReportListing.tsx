import type { ReportListingRequest } from '@buybuild/contracts/types';
import { reportListing } from '../../../shared/api/listings.api';
import { ReportOrBlock, type ReportReason } from '../../../shared/components/ReportOrBlock';

const REASONS: ReportReason<ReportListingRequest['reason']>[] = [
  {
    value: 'listed_by_broker',
    label: 'Listed by a broker',
    hint: 'It says owner, but a broker answered or asked for brokerage.',
  },
  {
    value: 'sold_or_rented',
    label: 'Already sold or rented',
    hint: 'It is no longer available.',
  },
  {
    value: 'wrong_info',
    label: 'Wrong details',
    hint: 'The price, size, photos or place do not match.',
  },
  {
    value: 'not_genuine',
    label: 'Fake or fraud',
    hint: 'The property or the poster is not real, or it looks like a scam.',
  },
  {
    value: 'abusive',
    label: 'Abusive or spam',
    hint: 'Rude, threatening or repeated unwanted calls or messages.',
  },
];

/**
 * "Report or block" under a listing. Three reports from different people hide
 * a listing until our team checks it, so the form says what each reason means.
 */
export function ReportListing({ listingCode }: { listingCode: string }) {
  return (
    <ReportOrBlock
      noun="listing"
      returnPath={`/properties/${listingCode}`}
      report={{ reasons: REASONS, send: (body) => reportListing(listingCode, body) }}
      block={{ from: 'listing', ref: listingCode, whom: 'the person who posted it' }}
    />
  );
}
