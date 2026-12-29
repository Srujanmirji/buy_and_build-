import {
  zListProviderRequest,
  zProviderStatusChange,
  zShowInterestRequest,
  zUpdateProviderRequest,
} from '@buybuild/contracts/schemas';
import { type RequestHandler, Router } from 'express';

import { noCache } from '../../platform/cache/response-cache.js';
import { BadRequestError } from '../../platform/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { TradesService } from './trades.service.js';

type Trades = Pick<
  TradesService,
  | 'categoryCounts'
  | 'changeStatus'
  | 'findPublic'
  | 'interestSummary'
  | 'list'
  | 'listMine'
  | 'listMyInterests'
  | 'search'
  | 'showInterest'
  | 'update'
>;
type Identity = Pick<IdentityService, 'requireUser'>;

/** Deep enough for any real directory; past it, a filter is the better answer. */
const MAX_OFFSET = 10_000;

/** A whole number of rows to skip. Anything else starts from the top. */
function asOffset(value: string | undefined): number | undefined {
  const offset = Number(value);
  return value !== undefined && Number.isInteger(offset) && offset >= 0 && offset <= MAX_OFFSET
    ? offset
    : undefined;
}

function asPrice(value: string | undefined): number | undefined {
  const price = Number(value);
  return value?.trim() && Number.isInteger(price) && price >= 0 && price <= 100_000_000
    ? price
    : undefined;
}

/** A star rating to filter by: a number from 1 to 5. */
function asRating(value: string | undefined): number | undefined {
  const rating = Number(value);
  return value !== undefined && value !== '' && rating >= 1 && rating <= 5 ? rating : undefined;
}

/**
 * The cached public read of one business, as the Redis cache keys it (the router
 * is mounted at /v1/providers). Purged when its owner edits it or changes its status.
 * shortcut: the same path with a query string is a separate key and waits out its 60 s TTL.
 */
export function publicProviderPaths(listingCode: string): string[] {
  return [`/v1/providers/${listingCode}`];
}

/** Public: browsing the trade directory should not require an account. */
/**
 * `cache` is the shared Redis response cache. It is attached, by name, to `/category-counts`,
 * `/search` and `/:listingCode` only: none takes a viewer or carries a phone number. `/:listingCode` matches
 * any single segment, so it is declared after `/mine` and `/me/...`, which handle their own
 * requests and never reach it. Never attach the cache by URL pattern, and never to a route that
 * reads the session: it stores a response by URL and replays it to whoever asks next.
 */
export function createTradesRouter(
  trades: Trades,
  identity: Identity,
  cache: RequestHandler = noCache,
): Router {
  const router = Router();

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zListProviderRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'A listing needs a business name, a trade and a city',
      );
    }

    response.status(201).json(await trades.list(parsed.data, user.id));
  });

  // Before /:listingCode, or "mine" would be read as a provider code.
  router.get('/mine', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await trades.listMine(user.id));
  });

  router.patch('/mine/:listingCode', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zUpdateProviderRequest.safeParse(request.body);
    if (!parsed.success)
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Check the business details and try again.',
      );

    response
      .status(200)
      .json(await trades.update(user.id, request.params.listingCode, parsed.data));
  });

  router.patch('/mine/:listingCode/status', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zProviderStatusChange.safeParse(request.body);
    if (!parsed.success)
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Choose pause, resume, unlist or request_review.',
      );

    response
      .status(200)
      .json(await trades.changeStatus(user.id, request.params.listingCode, parsed.data.action));
  });

  router.get('/mine/:listingCode/interests', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await trades.interestSummary(user.id, request.params.listingCode));
  });

  // Before /:listingCode, or "me" would be read as a provider code.
  router.get('/me/interests', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await trades.listMyInterests(user.id));
  });

  router.post('/:listingCode/interest', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zShowInterestRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Choose the service you are interested in.',
      );
    }

    response
      .status(201)
      .json(await trades.showInterest(request.params.listingCode, parsed.data, user.id));
  });

  router.get('/category-counts', cache, async (request, response) => {
    const city = request.query.city;
    if (typeof city !== 'string' || city.trim().length < 2 || city.length > 80)
      throw new BadRequestError('INVALID_FILTER', 'Choose a city to count providers in.');

    response.status(200).json(await trades.categoryCounts(city.trim()));
  });

  router.get('/search', cache, async (request, response) => {
    const query = request.query as Record<string, string | undefined>;
    for (const key of ['area', 'city', 'category', 'q']) {
      const value = query[key];
      const maxLength = key === 'category' ? 4000 : key === 'q' ? 120 : 2000;
      const maxItems = key === 'category' ? 150 : 50;
      if (
        value !== undefined &&
        (typeof value !== 'string' ||
          value.length > maxLength ||
          (key !== 'q' &&
            (value.split(',').length > maxItems || value.split(',').some((part) => !part.trim()))))
      )
        throw new BadRequestError('INVALID_FILTER', 'Use a valid filter value.');
    }
    if (query.minRating !== undefined && asRating(query.minRating) === undefined)
      throw new BadRequestError('INVALID_FILTER', 'A rating filter is a number from 1 to 5.');
    for (const key of ['minPricePaise', 'maxPricePaise']) {
      // Blank is a filter left empty, not a price of zero.
      if (query[key]?.trim() && asPrice(query[key]) === undefined)
        throw new BadRequestError('INVALID_FILTER', 'Use a valid price range.');
    }
    const asEnum = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
      value !== undefined && (allowed as readonly string[]).includes(value)
        ? (value as T)
        : undefined;

    response.status(200).json(
      await trades.search({
        area: query.area?.trim() || undefined,
        city: query.city?.trim() || undefined,
        q: query.q?.trim() || undefined,
        category: query.category?.trim() || undefined,
        minPricePaise: asPrice(query.minPricePaise),
        maxPricePaise: asPrice(query.maxPricePaise),
        minRating: asRating(query.minRating),
        sort: asEnum(query.sort, ['rating', 'experience', 'recent', 'lowest_rating'] as const),
        // Blank reads as 0: not asked for. The repository bounds the rest.
        limit: Number(query.limit) || undefined,
        offset: asOffset(query.offset),
      }),
    );
  });

  // Declared after /search so a provider code can never shadow it.
  router.get<{ listingCode: string }>('/:listingCode', cache, async (request, response) => {
    response.status(200).json(await trades.findPublic(request.params.listingCode));
  });

  return router;
}
