import type { NotificationInput } from './notifications.service.js';

/**
 * New homes match a buyer's saved search. The link is the page that lists
 * their saved searches, since an in-app link is a plain path with no query.
 */
export function savedSearchMatched(match: {
  userId: string;
  searchId: string;
  label: string;
  count: number;
  now: Date;
}): NotificationInput {
  const homes = match.count === 1 ? '1 new home matches' : `${match.count} new homes match`;
  return {
    userId: match.userId,
    kind: 'saved_search_match',
    title: 'New homes for your search',
    // The body is capped at 240 characters; a long label is cut, not refused.
    body: `${homes} “${match.label.slice(0, 120)}”. Open Saved searches to see ${match.count === 1 ? 'it' : 'them'}.`,
    link: '/account/searches',
    // One alert per search per day, however often the job runs.
    dedupeKey: `saved-search:${match.searchId}:${match.now.toISOString().slice(0, 10)}`,
  };
}
