import type { ReportListingRequest, ReportPageRequest } from '@buybuild/contracts/types';

/** What "Report or block" is about. The kind is also the block's `from`. */
export type ReportSubject = { kind: 'listing' | 'provider'; code: string };

export type ReportBody = ReportListingRequest | ReportPageRequest;

type Copy<Reason extends ReportBody['reason']> = {
  reasons: { id: Reason; label: string }[];
  question: string;
  received: string;
  alreadyReported: string;
  hint: string;
  blockTitle: string;
  /** Completes "Block …?" in the confirmation alert. */
  whom: string;
};

export const REPORT_COPY: {
  listing: Copy<ReportListingRequest['reason']>;
  provider: Copy<ReportPageRequest['reason']>;
} = {
  listing: {
    reasons: [
      { id: 'listed_by_broker', label: 'Listed by a broker' },
      { id: 'sold_or_rented', label: 'Already sold or rented' },
      { id: 'wrong_info', label: 'Wrong details' },
    ],
    question: 'What is wrong with this listing?',
    received: 'Thanks — our team will check this listing.',
    alreadyReported: 'You have already reported this listing. Our team will check it.',
    hint: 'Only our team reads this. The poster never sees who reported it.',
    blockTitle: 'Block the person who posted it',
    whom: 'the person who posted it',
  },
  provider: {
    reasons: [
      { id: 'wrong_info', label: 'Wrong details' },
      { id: 'not_genuine', label: 'Not genuine' },
      { id: 'abusive', label: 'Abusive or spam' },
    ],
    question: 'What is wrong with this business?',
    received: 'Thanks — our team will check this business.',
    alreadyReported: 'You have already reported this business. Our team will check it.',
    hint: 'Only our team reads this. The business never sees who reported it.',
    blockTitle: 'Block this business',
    whom: 'this business',
  },
};

const BASE = { listing: '/v1/listings', provider: '/v1/providers' };

export function reportPath({ kind, code }: ReportSubject): string {
  return `${BASE[kind]}/${encodeURIComponent(code)}/reports`;
}
