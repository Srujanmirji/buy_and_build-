import { zUpdateListingPhotoRequest } from '@buybuild/contracts/schemas';
import express, { Router } from 'express';

import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { isPhotoWidth, type PhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { ListingPhotosService } from './listing-photos.service.js';

type Photos = Pick<ListingPhotosService, 'add' | 'file' | 'list' | 'makeCover' | 'remove'>;
type Identity = Pick<IdentityService, 'requireUser'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed id is a missing thing, not a database error. */
export function uuidParam(value: string | undefined): string {
  if (value === undefined || !UUID.test(value)) {
    throw new NotFoundError('NOT_FOUND', 'Not found.');
  }
  return value;
}

/** Mounted under /v1/listings, beside the estate router. */
export function createListingPhotosRouter(photos: Photos, identity: Identity): Router {
  const router = Router();

  /**
   * The image itself. Declared first so `/photos/:id` is never read as a
   * listing id followed by "photos".
   *
   * A session is optional: without one only published listings' photos are
   * served. A stale or bad cookie is treated as no session rather than a 401,
   * because an <img> tag cannot do anything useful with a 401.
   */
  router.get('/photos/:photoId', async (request, response) => {
    const photoId = uuidParam(request.params.photoId);
    const token = readSessionToken(request);
    const viewer = token ? await identity.requireUser(token).catch(() => null) : null;

    // ?w=480 or ?w=1600 asks for a smaller copy; anything else is the original.
    const asked = Number(request.query.w);
    const width = isPhotoWidth(asked) ? asked : undefined;
    const file = await photos.file(photoId, viewer, width);

    response
      .status(200)
      .set({
        'Content-Type': file.contentType,
        'Content-Length': String(file.sizeBytes),
        // The type is ours, from the allowlist; never let a browser guess another.
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': photoCache(viewer !== null, width, file.isSized),
      });
    file.stream.pipe(response);
  });

  router.get('/:listingId/photos', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await photos.list(uuidParam(request.params.listingId), user.id));
  });

  /**
   * One photo as the raw request body — the same choice as KYC uploads, and
   * for the same reason: one file per request needs no multipart dependency.
   * The 8MB limit stops the bytes arriving; storage stops them being written.
   */
  router.post(
    '/:listingId/photos',
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' }),
    async (request, response) => {
      const user = await identity.requireUser(readSessionToken(request));

      if (!Buffer.isBuffer(request.body)) {
        throw new BadRequestError(
          'FILE_TYPE_NOT_ALLOWED',
          'Send the photo as JPEG, PNG or WebP, with a matching Content-Type.',
        );
      }

      response
        .status(201)
        .json(
          await photos.add(
            uuidParam(request.params.listingId),
            user.id,
            request.body,
            request.get('content-type') ?? '',
          ),
        );
    },
  );

  router.patch('/:listingId/photos/:photoId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    if (!zUpdateListingPhotoRequest.safeParse(request.body).success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Send { "isCover": true } to make a photo the cover.');
    }

    response
      .status(200)
      .json(
        await photos.makeCover(
          uuidParam(request.params.listingId),
          uuidParam(request.params.photoId),
          user.id,
        ),
      );
  });

  router.delete('/:listingId/photos/:photoId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    await photos.remove(
      uuidParam(request.params.listingId),
      uuidParam(request.params.photoId),
      user.id,
    );
    response.status(204).end();
  });

  return router;
}

/**
 * A photo never changes under its id (replacing one makes a new id), so a
 * public one can be cached hard, and a sized copy for good. The original sent
 * in place of a copy not made yet is cached only briefly, so the copy can take
 * its URL's place once the backfill makes it. Private ones must not be shared.
 */
function photoCache(isSignedIn: boolean, width: PhotoWidth | undefined, isSized: boolean): string {
  if (isSignedIn) return 'private, max-age=300';
  if (isSized) return 'public, max-age=31536000, immutable';
  return width === undefined ? 'public, max-age=86400' : 'public, max-age=3600';
}
