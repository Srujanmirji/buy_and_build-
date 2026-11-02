import {
  zModerateListingRequest,
  zSetListingAvailabilityRequest,
  zSubmitListingRequest,
  zUpdateListingRequest,
} from '@buybuild/contracts/schemas';
import { type RequestHandler, Router } from 'express';

import { BadRequestError } from '../../../platform/http/app-error.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { EstateService } from './listings.service.js';

type Estate = Pick<
  EstateService,
  | 'findPublic'
  | 'listMine'
  | 'moderate'
  | 'moderationQueue'
  | 'search'
  | 'setAvailability'
  | 'submit'
  | 'update'
  | 'shortlist'
  | 'addToShortlist'
  | 'removeFromShortlist'
  | 'similar'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'>;

/**
 * Browse responses are identical for every viewer — no session is read and no
 * phone is ever in them — so browsers and any CDN may reuse them briefly.
 */
const PUBLIC_CACHE = 'public, max-age=30, s-maxage=60';

/** YYYY-MM-DD that is a real day — 2026-02-30 is not a date to filter by. */
function isCalendarDate(value: string | undefined): value is string {
  if (value === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

const passThrough: RequestHandler = (_request, _response, next) => next();

const publicCacheHeader: RequestHandler = (_request, response, next) => {
  response.set('Cache-Control', PUBLIC_CACHE);
  next();
};

/**
 * `cache` is the shared Redis response cache for the public reads below; it
 * is only safe on them for the same reason as PUBLIC_CACHE.
 */
export function createEstateRouter(
  estate: Estate,
  identity: Identity,
  cache: RequestHandler = passThrough,
): Router {
  const router = Router();

  // The viewer-independent reads, and only those: anything that reads the
  // session must never be cached by URL.
  router.get(
    ['/search', '/public/:listingCode', '/public/:listingCode/similar'],
    publicCacheHeader,
    cache,
  );

  /**
   * Public browse. Declared before '/' so the authenticated my-listings route
   * below never shadows it.
   */
  router.get('/search', async (request, response) => {
    const query = request.query as Record<string, string | undefined>;
    /** A budget bound only counts if it is a whole, non-negative number. */
    const asPaise = (value: string | undefined) => {
      const paise = Number(value);
      return value !== undefined && Number.isInteger(paise) && paise >= 0 ? paise : undefined;
    };

    const asEnum = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
      value !== undefined && (allowed as readonly string[]).includes(value)
        ? (value as T)
        : undefined;

    /**
     * "2,3" → ['2', '3']. Unknown values are dropped rather than refused: a
     * shared link with a stale filter should still show results.
     */
    const asList = <T extends string>(value: string | undefined, allowed: readonly T[]) => {
      const picked = (value ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part): part is T => (allowed as readonly string[]).includes(part));
      return picked.length ? [...new Set(picked)] : undefined;
    };

    response.status(200).json(
      await estate.search({
        city: query.city?.trim() || undefined,
        q: query.q?.trim() || undefined,
        purpose: asEnum(query.purpose, ['sale', 'rent'] as const),
        propertyType: asList(query.propertyType, [
          'apartment', 'villa', 'plot', 'commercial_office',
          'commercial_shop', 'warehouse', 'industrial', 'agricultural',
        ] as const),
        sort: asEnum(query.sort, ['recent', 'price_low_high', 'price_high_low'] as const),
        minPricePaise: asPaise(query.minPricePaise),
        maxPricePaise: asPaise(query.maxPricePaise),
        bedrooms: asList(query.bedrooms, ['0', '1', '2', '3', '4'] as const)?.map(Number),
        furnishing: asList(query.furnishing, [
          'unfurnished', 'semi_furnished', 'fully_furnished',
        ] as const),
        possession: asEnum(query.possession, ['ready', 'under_construction'] as const),
        parking: asEnum(query.parking, ['two_wheeler', 'four_wheeler'] as const),
        listedBy: asEnum(query.listedBy, ['owner'] as const),
        verified: query.verified === 'true' ? true : undefined,
        postedBy: asList(query.postedBy, ['owner_unverified', 'owner_verified', 'agent_verified', 'bnb_verified_agent'] as const),
        tenant: asEnum(query.tenant, ['family', 'bachelor_men', 'bachelor_women', 'company'] as const),
        pets: query.pets === 'true' ? true : undefined,
        nonVeg: query.nonVeg === 'true' ? true : undefined,
        availableBy: isCalendarDate(query.availableBy) ? query.availableBy : undefined,
        limit: Number.isFinite(Number(query.limit)) ? Number(query.limit) : undefined,
        // A whole number of rows, read with the same check as an amount.
        offset: asPaise(query.offset),
      }),
    );
  });

  router.get('/public/:listingCode', async (request, response) => {
    response.status(200).json(await estate.findPublic(request.params.listingCode));
  });

  router.get('/public/:listingCode/similar', async (request, response) => {
    response.status(200).json(await estate.similar(request.params.listingCode));
  });

  /** A buyer's saved listings. Declared before any '/:listingId' route can claim the path. */
  router.get('/shortlist', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await estate.shortlist(user.id));
  });

  router.put('/shortlist/:listingCode', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    await estate.addToShortlist(user.id, request.params.listingCode);
    response.status(204).end();
  });

  router.delete('/shortlist/:listingCode', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    await estate.removeFromShortlist(user.id, request.params.listingCode);
    response.status(204).end();
  });

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zSubmitListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid listing');
    }

    response.status(201).json(await estate.submit(parsed.data, user.id));
  });

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await estate.listMine(user.id));
  });

  /**
   * The poster's own edit. Declared after '/admin/...' so neither shadows the
   * other, and after '/' so my-listings keeps its own route.
   */
  router.patch('/:listingId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zUpdateListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid listing edit');
    }

    response.status(200).json(await estate.update(request.params.listingId, user.id, parsed.data));
  });

  router.patch('/:listingId/availability', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zSetListingAvailabilityRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'isAvailable must be true or false');
    }

    response
      .status(200)
      .json(await estate.setAvailability(request.params.listingId, user.id, parsed.data));
  });

  router.get('/admin/queue', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await estate.moderationQueue());
  });

  router.patch('/admin/:listingId/moderate', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
    const parsed = zModerateListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'decision must be approve or reject');
    }

    response
      .status(200)
      .json(await estate.moderate(request.params.listingId, parsed.data, admin.id));
  });

  return router;
}
