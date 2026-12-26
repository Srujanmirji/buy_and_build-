import { zOwnProvider } from '@buybuild/contracts/schemas';
import type { OwnProvider, ProviderStatusChange } from '@buybuild/contracts/types';
// Type-only, so it is erased: these rules run in tests without a phone.
import type { StatusTone } from '@/features/ui/StatusPill';

/**
 * The owner's side of a business in the app: what its status is, what they
 * can do from it, and how an unlist is confirmed. Pure, so the rules are
 * tested without a phone. The web's business dashboard says the same.
 */

type Status = OwnProvider['status'];
export type BusinessAction = Exclude<ProviderStatusChange['action'], 'request_review'>;

/** Businesses this account has listed, keeping the status and our team's reason. */
export function parseMyBusinesses(json: unknown): OwnProvider[] {
  const unexpected = () => new Error('The server returned an unexpected response.');
  if (!Array.isArray(json)) throw unexpected();
  return json.map((row) => {
    const parsed = zOwnProvider.safeParse(row);
    if (!parsed.success) throw unexpected();
    return parsed.data;
  });
}

/**
 * The status as the owner should read it. `publishedAt` stays set after our
 * team pauses a business, so only `status` says whether it is live.
 */
export function businessStatus(business: Pick<OwnProvider, 'status' | 'reviewerFeedback'>): {
  label: string;
  tone: StatusTone;
  note: string;
} {
  switch (business.status) {
    case 'published':
      return { label: 'Live', tone: 'success', note: 'People can find it in search.' };
    case 'unavailable':
      return {
        label: 'Paused by you',
        tone: 'neutral',
        note: 'Hidden from search until you resume it.',
      };
    case 'paused':
      return {
        label: 'Paused by our team',
        tone: 'error',
        // The owner moves it on (request_review); our team doesn't look again unasked.
        note: `${business.reviewerFeedback ? `Hidden from search. Our team says: ${business.reviewerFeedback}` : 'Hidden from search.'} Fix it, then send it for review.`,
      };
    case 'pending_review':
      return {
        label: 'Under review',
        tone: 'progress',
        note: 'Hidden from search until our team publishes it.',
      };
    case 'archived':
      return { label: 'Unlisted', tone: 'neutral', note: 'Its quotes and bookings were closed.' };
    default:
      return { label: 'Not live', tone: 'warning', note: 'Hidden from search.' };
  }
}

/** The API edits these only; on any other it answers "no such provider". */
export const canEditBusiness = (status: Status) =>
  status === 'published' ||
  status === 'unavailable' ||
  status === 'paused' ||
  status === 'pending_review';

/** Only a live business has a public page; any other would 404. */
export const canOpenProfile = (status: Status) => status === 'published';

/**
 * Only what the API accepts from each status. It refuses to unlist a
 * business our team paused or is reviewing, so a team pause can't be dodged
 * by unlisting and listing again. Unlist is last: it can't be undone.
 */
export function businessActions(status: Status): BusinessAction[] {
  switch (status) {
    case 'published':
      return ['pause', 'unlist'];
    case 'unavailable':
      return ['resume', 'unlist'];
    default:
      return [];
  }
}

/** The pages an owner has for one business, at `/sell/{page}/{listingCode}`. */
export type BusinessPage = 'review' | 'interest' | 'verification' | 'work';

export const BUSINESS_PAGE_LABEL: Record<BusinessPage, string> = {
  review: 'Send for review',
  interest: 'Interest in your business',
  verification: 'Get your papers checked',
  work: 'Photos of your work',
};

/** Once they are checked it is not told to send them; the page stays. Only an owner's home is ever called verified. */
export const businessPageLabel = (page: BusinessPage, isVerified: boolean): string =>
  page === 'verification' && isVerified ? 'Papers checked' : BUSINESS_PAGE_LABEL[page];

export function businessPages(status: Status): BusinessPage[] {
  if (!canEditBusiness(status)) return [];
  const pages: BusinessPage[] = ['interest', 'verification', 'work'];
  return status === 'paused' ? ['review', ...pages] : pages;
}

export const BUSINESS_ACTION_LABEL: Record<BusinessAction, string> = {
  pause: 'Pause',
  resume: 'Resume',
  unlist: 'Unlist',
};

export interface AlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

/** What to tell the owner once a change has worked; the web's dashboard says the same. */
const DONE: Record<BusinessAction, string> = {
  pause: 'Paused. It’s hidden from search until you resume it.',
  resume: 'Live again. People can find it in search.',
  unlist:
    'Unlisted. Its quotes were withdrawn, unfinished bookings cancelled, and each customer told.',
};

interface ActionDeps {
  /** Alert.alert, passed in so tests can press the buttons. */
  alert: (title: string, message?: string, buttons?: AlertButton[]) => void;
  /** AccessibilityInfo.announceForAccessibility: the row's pill changes without a word. */
  announce: (message: string) => void;
  /** Sends the change; rejects with the server's reason. */
  change: (action: BusinessAction) => Promise<unknown>;
}

/**
 * Runs a chosen action. Pause and resume can be undone, so they go straight
 * through (HIG Alerts: no alert for common, undoable actions). Unlisting
 * can't, so it asks first, with Cancel and an Unlist button that isn't drawn
 * as destructive, because the owner chose it on purpose (HIG Alerts, the
 * Empty Trash example). Android shows the same two buttons as a dialog.
 */
export function chooseBusinessAction(
  action: BusinessAction,
  business: OwnProvider,
  deps: ActionDeps,
): void {
  const run = () =>
    void deps.change(action).then(
      () => deps.announce(DONE[action]),
      (error: unknown) =>
        deps.alert(
          'That didn’t work',
          error instanceof Error ? error.message : 'Could not change your business.',
        ),
    );
  if (action !== 'unlist') return run();
  deps.alert(
    `Unlist ${business.businessName}?`,
    'People won’t find it any more. Its quotes are withdrawn and unfinished bookings cancelled, and each customer is told. This can’t be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unlist', style: 'default', onPress: run },
    ],
  );
}

/**
 * Who is looking at a business's page. The public answer names no owner, so it
 * is the owner's when its code is in their own list. `unknown` while that list
 * is on its way: the owner must not be offered their own number or interest.
 */
export function businessViewer({
  isSignedIn,
  mine,
  isStuck,
  listingCode,
}: {
  isSignedIn: boolean;
  mine: readonly Pick<OwnProvider, 'listingCode'>[] | undefined;
  /** The list failed or cannot be asked for: the server still refuses an owner's interest. */
  isStuck: boolean;
  listingCode: string;
}): 'owner' | 'customer' | 'unknown' {
  if (!isSignedIn) return 'customer';
  if (mine)
    return mine.some((business) => business.listingCode === listingCode) ? 'owner' : 'customer';
  return isStuck ? 'customer' : 'unknown';
}
