import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';

/**
 * What an applicant is told about their own application.
 *
 * The screen used to switch on `under_review`, `personal_approved` and
 * `full_approved` — none of which the server has ever sent. Its vocabulary is
 * `submitted`, `identity_review`, `professional_review`, `more_info_required`,
 * `approved`, `rejected`, `temporarily_suspended` and `reverification_required`.
 * Only two words overlapped, so an applicant who had been approved saw no
 * icon, no heading and no explanation at all: every branch was false.
 *
 * One mapping, from the server's words, so the two cannot drift again without
 * a test failing.
 */
export interface ApplicationState {
  icon: MarketplaceIconName;
  title: string;
  body: string;
  /** How far along the timeline this status is: 1 submitted … 4 decided. */
  stage: 1 | 2 | 3 | 4;
  isDecided: boolean;
}

const SUBMITTED: ApplicationState = {
  icon: 'clock',
  title: 'Application under review',
  body: 'Thank you for applying. Our team is reviewing your details and will be in touch.',
  stage: 1,
  isDecided: false,
};

const STATES: Record<string, ApplicationState> = {
  draft: {
    icon: 'file',
    title: 'Application not sent yet',
    body: 'Our team sees your application once you send it from the Review step.',
    stage: 1,
    isDecided: false,
  },
  submitted: SUBMITTED,
  identity_review: {
    icon: 'clock',
    title: 'Checking your identity',
    body: 'We are verifying the Aadhaar and PAN details on your application.',
    stage: 2,
    isDecided: false,
  },
  professional_review: {
    icon: 'clock',
    title: 'Checking your business',
    body: 'Your identity is verified. We are now checking your business details.',
    stage: 3,
    isDecided: false,
  },
  more_info_required: {
    icon: 'alert',
    title: 'More information needed',
    body: 'We need something clarified before we can carry on. The note below says what.',
    stage: 2,
    isDecided: false,
  },
  approved: {
    icon: 'check',
    title: 'You are approved to sell',
    body: 'You can now set your prices, choose the pincodes you serve, and list what you sell.',
    stage: 4,
    isDecided: true,
  },
  rejected: {
    icon: 'close',
    title: 'Application not approved',
    body: 'We are unable to approve this application. The reason is below.',
    stage: 4,
    isDecided: true,
  },
  temporarily_suspended: {
    icon: 'ban',
    title: 'Selling is paused',
    body: 'This account is suspended, so nothing you list is on sale. The reason is below.',
    stage: 4,
    isDecided: true,
  },
  reverification_required: {
    icon: 'alert',
    title: 'Please verify again',
    body: 'Something on your application needs verifying again before you can carry on selling.',
    stage: 2,
    isDecided: false,
  },
};

/**
 * An unknown status reads as "under review" rather than as nothing.
 *
 * A status this build has never heard of means the server is ahead of it, and
 * a blank screen is a worse answer than a cautious one — the applicant at
 * least knows their application exists and is being looked at.
 */
export function describeApplication(status: string): ApplicationState {
  return STATES[status] ?? SUBMITTED;
}
