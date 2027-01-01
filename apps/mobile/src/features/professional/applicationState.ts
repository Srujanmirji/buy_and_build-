import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { formatShortDate } from '../../lib/dates.ts';

export type ApplicationTone = 'neutral' | 'progress' | 'success' | 'warning' | 'error';

export interface ApplicationState {
  /** The pill's word; the colour only repeats it. */
  pill: string;
  tone: ApplicationTone;
  title: string;
  copy: string;
  /** What the poster can do about it, on the website (the application form lives there). */
  action?: { label: string; path: string };
}

const ONBOARDING = '/agent/onboarding';

/** The website's wording for each status (AgentStatusPage), so the two read the same. */
const STATES: Record<string, ApplicationState> = {
  draft: {
    pill: 'Not sent',
    tone: 'neutral',
    title: 'Not sent yet',
    copy: 'Your application is started but has not been submitted.',
    action: { label: 'Continue your application', path: ONBOARDING },
  },
  submitted: {
    pill: 'In review',
    tone: 'progress',
    title: 'With our verification team',
    copy: 'We are checking your details against your PAN scan. You will get a notification with the decision.',
  },
  identity_review: {
    pill: 'In review',
    tone: 'progress',
    title: 'Identity being checked',
    copy: 'Your documents are open with a reviewer. They cannot be changed until the review is done.',
  },
  professional_review: {
    pill: 'In review',
    tone: 'progress',
    title: 'Final checks',
    copy: 'Your identity is verified. A reviewer is finishing the last checks.',
  },
  more_info_required: {
    pill: 'Needs more',
    tone: 'warning',
    title: 'We need a little more',
    copy: 'Read the note from our team below, fix what it asks, and submit again.',
    action: { label: 'Update your application', path: ONBOARDING },
  },
  approved: {
    pill: 'Approved',
    tone: 'success',
    title: 'You are a Buy N Build agent',
    // Not the website's sentence: an agent's own listings earn nothing (AgentEarningsPage says so).
    copy: 'You earn points when a property someone else posts with your code passes review.',
    action: { label: 'Open your agent dashboard', path: '/agent/dashboard' },
  },
  rejected: {
    pill: 'Not approved',
    tone: 'error',
    title: 'Not approved',
    copy: 'Read the reason below. You can correct your details and apply again.',
    action: { label: 'Apply again', path: ONBOARDING },
  },
};

const UNKNOWN: ApplicationState = {
  pill: 'In review',
  tone: 'progress',
  title: 'Under review',
  copy: 'Our team is looking at your application.',
};

/** What an application's status means for the person, and what they can do about it. */
export interface ApplicationStep {
  title: string;
  note: string | null;
  state: 'done' | 'now' | 'stuck' | 'later';
}

/**
 * The way to an answer, from the application's status alone: the API does not say
 * which paper is being read. Empty once it is decided, or when the status is not known here.
 */
export function applicationSteps({
  status,
  submittedAt,
}: Pick<AgentApplicationStatus, 'status' | 'submittedAt'>): ApplicationStep[] {
  const papers = PAPERS[status];
  if (!papers) return [];
  return [
    { title: 'Application sent', note: formatShortDate(submittedAt), state: 'done' },
    { title: 'Your papers', ...papers },
    papers.state === 'done'
      ? { title: 'Final check', note: 'Our team is finishing this now', state: 'now' }
      : { title: 'Final check', note: 'After your papers are clear', state: 'later' },
  ];
}

const PAPERS: Record<string, Pick<ApplicationStep, 'note' | 'state'>> = {
  submitted: { note: 'Our team is checking them', state: 'now' },
  identity_review: { note: 'Our team is checking them', state: 'now' },
  professional_review: { note: 'Checked', state: 'done' },
  more_info_required: { note: 'Waiting for you to send them again', state: 'stuck' },
};

export function applicationState(
  application: Pick<AgentApplicationStatus, 'status'>,
): ApplicationState {
  return STATES[application.status] ?? UNKNOWN;
}

/**
 * Whether the API will refuse "Owner" on this account's listings: any
 * application in any status makes the account a registered professional
 * (draft and rejected included), not only an approved one.
 */
export function isRegisteredProfessional(
  application: AgentApplicationStatus | null | undefined,
  accountRole?: string | null,
): boolean {
  // The API also counts an account whose role is agent, with or without an application.
  return Boolean(application) || accountRole === 'agent';
}

/** Said before the first save when a registered professional picks "Owner"; the API would refuse it. */
export const OWNER_BLOCKED =
  'Your account is registered as an agent or builder, so it cannot post as Owner. Under “Who are you?”, choose Agent or Builder. We check the listing before it goes live.';

/** The reason a draft's "I am" cannot be Owner for this account, or null; the API refuses it with PROFESSIONAL_CANNOT_POST_AS_OWNER. */
export function ownerRoleProblem(
  role: string,
  application: AgentApplicationStatus | null | undefined,
  accountRole?: string | null,
): string | null {
  return role === 'owner' && isRegisteredProfessional(application, accountRole)
    ? OWNER_BLOCKED
    : null;
}
