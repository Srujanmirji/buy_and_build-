import type { Logger } from 'pino';

import { BadRequestError, ConflictError } from '../../../platform/http/app-error.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { savedSearchMatched } from '../../notifications/saved-search-messages.js';
import type { ListingSearch } from '../listings/listings.repository.js';
import { parseSearchQuery } from '../listings/search-query.js';
import type { SavedSearchesRepository } from './saved-searches.repository.js';

type Repository = Pick<
  SavedSearchesRepository,
  'add' | 'due' | 'listForUser' | 'markNotified' | 'remove' | 'touchChecked'
>;

export const MAX_SAVED_SEARCHES = 10;
/** Alerts are at most one a day per search. */
const ALERT_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Searches looked at per run; the rest wait for the next hour. */
const RUN_BATCH = 200;

/**
 * The filters /v1/listings/search understands, and nothing else, may be saved:
 * read from the search's own parser, so a filter added there is saved too.
 * Paging and order are left out; an alert counts what is new, not a page of it.
 */
const QUERY_KEYS = new Set(
  Object.keys(parseSearchQuery({})).filter((key) => !['limit', 'offset', 'sort'].includes(key)),
);

/**
 * A saved search opens on the properties pages, as a path and query: never another site.
 * The last six are what `encodeURIComponent` leaves as they are ("Teacher's Colony");
 * they are stored encoded, which is all the table's own check allows.
 */
const URL_PATTERN = /^\/properties\/[A-Za-z0-9/_?=&,.%+!'()*~-]*$/;

const encoded = (url: string): string =>
  url.replace(/[!'()*~]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);

function cleanQuery(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestError('INVALID_SEARCH', 'Send the search as its filters.');
  }
  const kept: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!QUERY_KEYS.has(key)) continue;
    const text = typeof raw === 'number' ? String(raw) : raw;
    if (typeof text !== 'string' || text.length === 0 || text.length > 200) continue;
    // A value the search would drop (a 1e21 budget, a made-up type) is not stored either.
    if (parseSearchQuery({ [key]: text })[key as keyof ListingSearch] === undefined) continue;
    kept[key] = text;
  }
  return kept;
}

export class SavedSearchesService {
  constructor(
    private readonly repository: Repository,
    /** The public search, for counting what is new. */
    private readonly search: (filters: ListingSearch) => Promise<{ total: number }>,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    private readonly logger?: Pick<Logger, 'error'>,
  ) {}

  list(userId: string) {
    return this.repository.listForUser(userId);
  }

  async add(userId: string, body: { label: unknown; url: unknown; query: unknown }) {
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 120) : '';
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (label === '' || url.length > 600 || !URL_PATTERN.test(url)) {
      throw new BadRequestError('INVALID_SEARCH', 'That search cannot be saved.');
    }
    const apiQuery = cleanQuery(body.query);

    const saved = await this.repository.add({ userId, label, url: encoded(url), apiQuery }, MAX_SAVED_SEARCHES);
    if (!saved) {
      throw new ConflictError(
        'SAVED_SEARCH_LIMIT',
        `You can save ${MAX_SAVED_SEARCHES} searches. Remove one to save another.`,
      );
    }
    return saved;
  }

  remove(userId: string, id: string) {
    return this.repository.remove(userId, id);
  }

  /**
   * Looks at every search that is due and tells its owner when new homes match
   * it since they were last told, at most once a day per search. One search
   * failing does not stop the rest.
   */
  async runAlerts(now: Date = new Date()): Promise<{ checked: number; alerted: number }> {
    if (!this.notifications) return { checked: 0, alerted: 0 };
    const notifications = this.notifications;
    const before = new Date(now.getTime() - ALERT_INTERVAL_MS);
    const due = await this.repository.due(before, RUN_BATCH);
    let alerted = 0;

    for (const saved of due) {
      try {
        const { total } = await this.search({
          ...parseSearchQuery(saved.apiQuery),
          publishedAfter: saved.newSince,
          limit: 1,
          offset: 0,
        });
        if (total === 0) {
          await this.repository.touchChecked(saved.id, now);
          continue;
        }
        const sent = await this.repository.markNotified(saved.id, before, now, async (tx) => {
          await notifications.record(
            tx,
            savedSearchMatched({ userId: saved.userId, searchId: saved.id, label: saved.label, count: total, now }),
          );
        });
        if (sent) alerted += 1;
      } catch (error) {
        // Left due; the next run tries again. A bad search must not stall the
        // others, but it is logged: one that fails every hour is a bug.
        this.logger?.error({ err: error, savedSearchId: saved.id }, 'saved-search alert failed');
        await this.repository.touchChecked(saved.id, now).catch((touchError: unknown) => {
          this.logger?.error({ err: touchError, savedSearchId: saved.id }, 'saved search could not be marked checked');
        });
      }
    }
    return { checked: due.length, alerted };
  }
}
