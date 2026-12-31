import type { ReportListingRequest, ReportPageRequest } from '@buybuild/contracts/types';

/** What a report is about. Except for a lead, a product and a shop, the kind is also the block's `from`. */
export type ReportSubject = {
  kind: 'listing' | 'provider' | 'project' | 'builder' | 'requirement' | 'response' | 'lead' | 'material' | 'seller';
  code: string;
};

/** What "Report or block" is about. A lead has its own block button on its sheet; a product has nobody behind it to block; a shop has no block. */
export type BlockableSubject = { kind: Exclude<ReportSubject['kind'], 'lead' | 'material' | 'seller'>; code: string };

export type ReportBody = ReportListingRequest | ReportPageRequest;

/** Why "Send report" is off, or nothing once a reason is chosen. */
export const reportWhy = (reason: ReportBody['reason'] | null): string =>
  reason === null ? 'Choose a reason to send the report.' : '';

type Copy<Reason extends ReportBody['reason']> = {
  reasons: { id: Reason; label: string }[];
  question: string;
  received: string;
  alreadyReported: string;
  hint: string;
};

type BlockCopy = {
  blockTitle: string;
  blockText: string;
  /** The body of the confirmation alert. */
  confirmText: string;
  /** Completes "Block …?" in the confirmation alert. */
  whom: string;
};

/** The confirmation for a block made from a lead, a listing or a business. */
export const CONTACT_CONFIRM =
  'They won’t be able to reveal your number or send you enquiries. Their leads leave your Leads, and their properties and businesses leave your app. They are not told, and nothing is deleted. You can unblock them in the You tab.';

const CONTACT_BLOCK =
  'They can’t reveal your number or send you enquiries, and their properties and businesses leave your app. They are not told.';

// A block from a project or a builder: the server hides their listings and
// businesses only, so never say their projects or builder page leave.
const BUILDER_STAYS = 'homes and businesses they list leave your app. Their projects and builder page still show.';
const BUILDER_BLOCK = `They can’t reveal your number or send you enquiries, and ${BUILDER_STAYS} They are not told.`;
const BUILDER_CONFIRM =
  'They won’t be able to reveal your number or send you enquiries. Their leads leave your Leads. Homes and businesses they list leave your app. Their projects and builder page still show. They are not told, and nothing is deleted. You can unblock them in the You tab.';

// A block from the board or from a response hides things only there: never say their leads or what they list leave.
const NO_CONTACT =
  'They can’t newly get your number, send you enquiries or see your requirements. They are not told, and your Leads don’t change.';
const BOARD_BLOCK = `Posts like this one from them leave your board. ${NO_CONTACT}`;
const RESPONSE_BLOCK = `Their responses are hidden. ${NO_CONTACT}`;
const UNDOABLE = 'You can unblock them in the You tab.';

/** The three reasons the API takes for anything but a listing. */
const REASONS: Copy<ReportPageRequest['reason']>['reasons'] = [
  { id: 'wrong_info', label: 'The details are wrong' },
  { id: 'not_genuine', label: 'It does not look real' },
  { id: 'abusive', label: 'It is rude or spam' },
];

export const REPORT_COPY: {
  listing: Copy<ReportListingRequest['reason']> & BlockCopy;
  provider: Copy<ReportPageRequest['reason']> & BlockCopy;
  project: Copy<ReportPageRequest['reason']> & BlockCopy;
  builder: Copy<ReportPageRequest['reason']> & BlockCopy;
  requirement: Copy<ReportPageRequest['reason']> & BlockCopy;
  response: Copy<ReportPageRequest['reason']> & BlockCopy;
  lead: Copy<ReportPageRequest['reason']>;
  material: Copy<ReportPageRequest['reason']>;
  seller: Copy<ReportPageRequest['reason']>;
} = {
  listing: {
    reasons: [
      { id: 'listed_by_broker', label: 'A broker posted it as an owner' },
      { id: 'sold_or_rented', label: 'It is sold or rented already' },
      { id: 'wrong_info', label: 'The details are wrong' },
      { id: 'not_genuine', label: 'It looks fake or like a fraud' },
      { id: 'abusive', label: 'It is rude or spam' },
    ],
    question: 'What is wrong with this listing?',
    received: 'Thanks. Our team will check this listing.',
    alreadyReported: 'You have already reported this listing. Our team will check it.',
    hint: 'Only our team reads this. The poster never sees who reported it.',
    blockTitle: 'Block the person who posted it',
    blockText: CONTACT_BLOCK,
    confirmText: CONTACT_CONFIRM,
    whom: 'the person who posted it',
  },
  provider: {
    reasons: REASONS,
    question: 'What is wrong with this business?',
    received: 'Thanks. Our team will check this business.',
    alreadyReported: 'You have already reported this business. Our team will check it.',
    hint: 'Only our team reads this. The business never sees who reported it.',
    blockTitle: 'Block this business',
    blockText: CONTACT_BLOCK,
    confirmText: CONTACT_CONFIRM,
    whom: 'this business',
  },
  project: {
    reasons: REASONS,
    question: 'What is wrong with this project?',
    received: 'Thanks. Our team will check this project.',
    alreadyReported: 'You have already reported this project. Our team will check it.',
    hint: 'Only our team reads this. The builder never sees who reported it.',
    blockTitle: 'Block this builder',
    blockText: BUILDER_BLOCK,
    confirmText: BUILDER_CONFIRM,
    whom: 'this builder',
  },
  builder: {
    reasons: REASONS,
    question: 'What is wrong with this builder?',
    received: 'Thanks. Our team will check this builder.',
    alreadyReported: 'You have already reported this builder. Our team will check it.',
    hint: 'Only our team reads this. The builder never sees who reported it.',
    blockTitle: 'Block this builder',
    blockText: BUILDER_BLOCK,
    confirmText: BUILDER_CONFIRM,
    whom: 'this builder',
  },
  requirement: {
    reasons: REASONS,
    question: 'What is wrong with this post?',
    received: 'Thanks. Our team will check this post.',
    alreadyReported: 'You have already reported this post. Our team will check it.',
    hint: 'Only our team reads this. The person who posted it never sees who reported it.',
    blockTitle: 'Block the person who posted it',
    blockText: BOARD_BLOCK,
    confirmText: `${BOARD_BLOCK} ${UNDOABLE}`,
    whom: 'the person who posted it',
  },
  response: {
    reasons: REASONS,
    question: 'What is wrong with this response?',
    received: 'Thanks. Our team will check this response.',
    alreadyReported: 'You have already reported this response. Our team will check it.',
    hint: 'Only our team reads this. The person who sent it never sees who reported it.',
    blockTitle: 'Block the person who sent it',
    blockText: RESPONSE_BLOCK,
    confirmText: `${RESPONSE_BLOCK} ${UNDOABLE}`,
    whom: 'the person who sent it',
  },
  lead: {
    reasons: REASONS,
    question: 'What is wrong with this lead?',
    received: 'Thanks. Our team will check this lead.',
    alreadyReported: 'You have already reported this lead. Our team will check it.',
    hint: 'Only our team reads this. The buyer never sees who reported it.',
  },
  material: {
    reasons: REASONS,
    question: 'What is wrong with this product?',
    received: 'Thanks. Our team will check this product.',
    alreadyReported: 'You have already reported this product. Our team will check it.',
    hint: 'Only our team reads this. Sellers never see who reported it.',
  },
  seller: {
    reasons: REASONS,
    question: 'What is wrong with this shop?',
    received: 'Thanks. Our team will check this shop.',
    alreadyReported: 'You have already reported this shop. Our team will check it.',
    hint: 'Only our team reads this. The shop never sees who reported it.',
  },
};

const BASE: Record<ReportSubject['kind'], string> = {
  listing: '/v1/listings',
  provider: '/v1/providers',
  project: '/v1/projects/public',
  builder: '/v1/projects/builders',
  requirement: '/v1/listings/requirements',
  response: '/v1/listings/requirement-responses',
  lead: '/v1/contact-reveals/received',
  material: '/v1/catalogue/skus',
  seller: '/v1/catalogue/sellers',
};

export function reportPath({ kind, code }: ReportSubject): string {
  return `${BASE[kind]}/${encodeURIComponent(code)}/reports`;
}
