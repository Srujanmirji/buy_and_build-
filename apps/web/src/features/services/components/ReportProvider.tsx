import type { ReportPageRequest } from '@buybuild/contracts/types';
import { reportProvider } from '../../../shared/api/reports.api';
import { ReportOrBlock, type ReportReason } from '../../../shared/components/ReportOrBlock';

const REASONS: ReportReason<ReportPageRequest['reason']>[] = [
  { value: 'wrong_info', label: 'Wrong details', hint: 'The services, area, experience or photos do not match.' },
  { value: 'not_genuine', label: 'Not genuine', hint: 'A fake business, or work and reviews that are not theirs.' },
  { value: 'abusive', label: 'Abusive or spam', hint: 'Rude, threatening or repeated unwanted calls or messages.' },
];

/** "Report or block" on a service business's page. */
export function ReportProvider({ listingCode }: { listingCode: string }) {
  return (
    <ReportOrBlock
      noun="business"
      returnPath={`/services/${listingCode}`}
      report={{ reasons: REASONS, send: (body) => reportProvider(listingCode, body) }}
      block={{ from: 'provider', ref: listingCode, whom: 'this business' }}
    />
  );
}
