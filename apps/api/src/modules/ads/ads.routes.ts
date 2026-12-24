import { zAdInput, zAdPatch } from '@buybuild/contracts/schemas';
import { type RequestHandler, Router } from 'express';
import type { z } from 'zod';

import { noCache } from '../../platform/cache/response-cache.js';
import { uploadBody } from '../../platform/http/upload-body.js';
import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import { sendStream } from '../../platform/http/send-stream.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { type AdsService, isAdPlacement } from './ads.service.js';

type Identity = Pick<IdentityService, 'requireAdmin'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;
type Ads = Pick<
  AdsService,
  | 'create'
  | 'follow'
  | 'image'
  | 'list'
  | 'placementAd'
  | 'recordImpression'
  | 'remove'
  | 'setImage'
  | 'update'
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CITY_LENGTH = 80;

/** A malformed id is a missing ad, not a database error. */
function adId(value: string | undefined): string {
  if (value === undefined || !UUID.test(value))
    throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
  return value;
}

function parsed<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const field = result.error.issues[0]?.path.join('.') ?? 'body';
    throw new BadRequestError('INVALID_REQUEST_BODY', `Check the ${field} field.`);
  }
  return result.data;
}

/**
 * Mounted at /v1/ads.
 *
 * `cache` goes on the placement read only: it is the same for every visitor and
 * reads no session. The counters and the redirect must reach the database every
 * time, and the staff routes read the session.
 */
export function createAdsRouter(
  ads: Ads,
  identity: Identity,
  cache: RequestHandler = noCache,
): Router {
  const router = Router();

  // --- staff (fixed paths first, so `admin` is never read as an ad id) --------

  const requireAdsOps = (token: string | undefined) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(token, ['catalogue_ops'])
      : identity.requireAdmin(token);

  router.get('/admin', async (request, response) => {
    await requireAdsOps(readSessionToken(request));
    response.status(200).json(await ads.list());
  });

  router.post('/admin', async (request, response) => {
    const admin = await requireAdsOps(readSessionToken(request));
    response.status(201).json(await ads.create(parsed(zAdInput, request.body), admin.id));
  });

  router.patch('/admin/:adId', async (request, response) => {
    const admin = await requireAdsOps(readSessionToken(request));
    const id = adId(request.params.adId);
    response.status(200).json(await ads.update(id, parsed(zAdPatch, request.body), admin.id));
  });

  router.delete('/admin/:adId', async (request, response) => {
    const admin = await requireAdsOps(readSessionToken(request));
    await ads.remove(adId(request.params.adId), admin.id);
    response.status(204).end();
  });

  /** One image as the raw request body, as for listing photos: no multipart dependency. */
  router.put(
    '/admin/:adId/image',
    uploadBody(
      (request) => requireAdsOps(readSessionToken(request)),
      { type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' },
    ),
    async (request, response) => {
      const admin = await requireAdsOps(readSessionToken(request));
      const bytes = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      const contentType =
        String(request.headers['content-type'] ?? '')
          .split(';')[0]
          ?.trim() ?? '';
      response
        .status(200)
        .json(await ads.setImage(adId(request.params.adId), bytes, contentType, admin.id));
    },
  );

  // --- public ---------------------------------------------------------------

  router.get('/', cache, async (request, response) => {
    const { placement, city } = request.query;
    if (!isAdPlacement(placement)) {
      throw new BadRequestError('INVALID_PLACEMENT', 'Unknown ad placement.');
    }
    const cityText = typeof city === 'string' ? city.slice(0, MAX_CITY_LENGTH) : null;
    response.status(200).json(await ads.placementAd(placement, cityText));
  });

  router.post('/:adId/impressions', async (request, response) => {
    // A bad id is ignored rather than refused: a beacon has no one to tell.
    const id = request.params.adId;
    if (UUID.test(id)) await ads.recordImpression(id);
    response.status(204).end();
  });

  /** The destination is read from the ad, never from the request: not an open redirect. */
  router.get('/:adId/click', async (request, response) => {
    const target = await ads.follow(adId(request.params.adId));
    response.set('Cache-Control', 'no-store').redirect(302, target);
  });

  router.get('/:adId/image', async (request, response) => {
    const file = await ads.image(adId(request.params.adId));
    response.status(200).set({
      'Content-Type': file.contentType,
      'Content-Length': String(file.sizeBytes),
      'X-Content-Type-Options': 'nosniff',
      // The URL carries a version that changes with the image.
      'Cache-Control': 'public, max-age=86400',
    });
    await sendStream(file.stream, response);
  });

  return router;
}
