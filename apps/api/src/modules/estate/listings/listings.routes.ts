import {
  zModerateListingRequest,
  zRemoveListingPhotoRequest,
  zSetListingAvailabilityRequest,
  zSetListingPausedRequest,
  zStartListingDraftRequest,
  zSubmitListingRequest,
  zTakeDownListingRequest,
  zUpdateListingRequest,
} from '@buybuild/contracts/schemas';
import { type RequestHandler, Router } from 'express';

import { BadRequestError } from '../../../platform/http/app-error.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import { uuidParam } from '../photos/listing-photos.routes.js';
import { parseSearchQuery } from './search-query.js';
import type { EstateService } from './listings.service.js';

type Estate = Pick<
  EstateService,
  | 'deleteOwned'
  | 'findPublic'
  | 'findUnavailable'
  | 'recordView'
  | 'listMine'
  | 'countMine'
  | 'findOwn'
  | 'publish'
  | 'startDraft'
  | 'moderate'
  | 'moderationQueue'
  | 'takeDown'
  | 'removePhoto'
  | 'search'
  | 'setAvailability'
  | 'renew'
  | 'setPaused'
  | 'submit'
  | 'update'
  | 'shortlist'
  | 'addToShortlist'
  | 'removeFromShortlist'
  | 'similar'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

/**
 * Browse responses are identical for every viewer — no session is read and no
 * phone is ever in them — so browsers and any CDN may reuse them briefly.
 */
const PUBLIC_CACHE = 'public, max-age=30, s-maxage=60';

/**
 * The cached public reads of one listing, as the Redis cache keys them (the
 * router is mounted at /v1/listings). Purged when the listing stops being public.
 * shortcut: the same path with a query string is a separate key and waits out its
 * 60 s TTL; key these routes by path alone if that ever matters.
 */
export function publicListingPaths(listingCode: string): string[] {
  const base = `/v1/listings/public/${listingCode}`;
  return [base, `${base}/similar`];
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
    response.status(200).json(await estate.search(parseSearchQuery(request.query)));
  });

  router.get('/public/:listingCode', async (request, response) => {
    response.status(200).json(await estate.findPublic(request.params.listingCode));
  });

  // Not in the cached list above: a paused listing that resumes must not be
  // served as paused, and a count must reach the handler.
  router.get('/public/:listingCode/unavailable', async (request, response) => {
    response.status(200).json(await estate.findUnavailable(request.params.listingCode));
  });

  router.post('/public/:listingCode/views', async (request, response) => {
    const token = readSessionToken(request);
    // A bad or missing session is just an anonymous viewer here, never an error.
    const viewer = token ? await identity.requireUser(token).then((user) => user.id, (): null => null) : null;

    await estate.recordView(request.params.listingCode, viewer);
    response.status(204).end();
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

  /** The form's first step, saved as a draft. Before '/:listingId' so neither shadows the other. */
  router.post('/drafts', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zStartListingDraftRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid draft');
    }

    response.status(201).json(await estate.startDraft(parsed.data, user.id));
  });

  router.get('/:listingId/edit', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await estate.findOwn(uuidParam(request.params.listingId), user.id));
  });

  router.post('/:listingId/publish', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await estate.publish(uuidParam(request.params.listingId), user.id));
  });

  // The body stays a bare array so builds already installed keep working; the
  // total rides in a header so a client can tell older listings exist.
  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const page = myListingsPage(request.query.limit, request.query.offset);
    const [items, total] = await Promise.all([estate.listMine(user.id, page), estate.countMine(user.id)]);

    response.status(200).setHeader('X-Total-Count', String(total)).json(items);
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

  /** The poster deletes their own listing for good. Someone else's is "not found". */
  router.delete('/:listingId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    await estate.deleteOwned(request.params.listingId, user.id);
    response.status(204).end();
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

  router.patch('/:listingId/pause', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zSetListingPausedRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'isPaused must be true or false');
    }

    response.status(200).json(await estate.setPaused(request.params.listingId, user.id, parsed.data));
  });

  /** "Keep it live" before expiry, or "Renew" after. */
  router.post('/:listingId/renew', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await estate.renew(uuidParam(request.params.listingId), user.id));
  });

  const requireModerator = (token: string | undefined) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(token, ['moderator'])
      : identity.requireAdmin(token);

  router.get('/admin/queue', async (request, response) => {
    await requireModerator(readSessionToken(request));

    response.status(200).json(await estate.moderationQueue());
  });

  router.post('/admin/:listingId/take-down', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const listingId = uuidParam(request.params.listingId);
    const parsed = zTakeDownListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'reason must be text of at most 1000 characters');
    }

    response.status(200).json(await estate.takeDown(listingId, parsed.data, admin.id));
  });

  router.post('/admin/:listingId/photos/:photoId/remove', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const listingId = uuidParam(request.params.listingId);
    const photoId = uuidParam(request.params.photoId);
    const parsed = zRemoveListingPhotoRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'reason must be text of 3 to 300 characters');
    }

    await estate.removePhoto(listingId, photoId, parsed.data, admin.id);
    response.status(204).end();
  });

  router.patch('/admin/:listingId/moderate', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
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

export const MY_LISTINGS_PAGE_SIZE = 100;

/** limit 1-100 (default 100) and offset from 0; anything else is refused, not silently ignored. */
export function myListingsPage(limit: unknown, offset: unknown): { limit: number; offset: number } {
  const size = limit === undefined ? MY_LISTINGS_PAGE_SIZE : wholeNumber(limit);
  const skip = offset === undefined ? 0 : wholeNumber(offset);
  if (size === null || size < 1 || size > MY_LISTINGS_PAGE_SIZE || skip === null) {
    throw new BadRequestError('INVALID_PAGE', 'limit must be a whole number from 1 to 100, and offset a whole number from 0.');
  }
  return { limit: size, offset: skip };
}

function wholeNumber(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) return null;
  return Number(value);
}
