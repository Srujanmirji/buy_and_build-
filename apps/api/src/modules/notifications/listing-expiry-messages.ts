import { fit, type NotificationInput } from './notifications.service.js';

/** The listing a reminder or expiry notice is about, and the period it belongs to. */
export interface ExpiryNotice {
  userId: string;
  listingCode: string;
  title: string;
  confirmedAt: Date;
}

const LINK = '/sell/listed';

/**
 * Day 53: the owner has a week to say it is still there. Titles are capped at
 * 80 characters, so a long listing title is cut to fit around the question.
 */
export function listingExpiring(notice: ExpiryNotice): NotificationInput {
  return {
    userId: notice.userId,
    kind: 'listing_expiring',
    title: `Is ${fit(notice.title, 60)} still available?`,
    body: 'It leaves search in 7 days unless you keep it live. Open My listings to keep it live, or mark it sold or rented.',
    link: LINK,
    // One per listing per period: dedupe keys are unique across all time, so a
    // per-listing key would silence every reminder after the first renewal.
    dedupeKey: `listing-expiring:${notice.listingCode}:${notice.confirmedAt.toISOString()}`,
  };
}

/** Day 60 or later: out of search until the owner renews it. */
export function listingExpired(notice: ExpiryNotice): NotificationInput {
  return {
    userId: notice.userId,
    kind: 'listing_expired',
    title: 'Your listing has expired',
    body: `“${fit(notice.title, 120)}” is out of search because nobody confirmed it was still available. Renew it from My listings to put it back.`,
    link: LINK,
    dedupeKey: `listing-expired:${notice.listingCode}:${notice.confirmedAt.toISOString()}`,
  };
}
