import { zListingPhotoTag, zUpdateListingPhotoRequest } from '@buybuild/contracts/schemas';
import { type Request, Router } from 'express';

import { uploadBody } from '../../../platform/http/upload-body.js';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { sendStream } from '../../../platform/http/send-stream.js';
import { isPhotoWidth, type PhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { ImageKind, PhotoTag } from '../listings/listings.repository.js';
import type { ListingPhotosService } from './listing-photos.service.js';

type Photos = Pick<ListingPhotosService, 'add' | 'file' | 'list' | 'remove' | 'update'>;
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
    await sendStream(file.stream, response);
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
    uploadBody(
      (request) => identity.requireUser(readSessionToken(request)),
      { type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' },
    ),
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
            uploadOptions(request.query),
          ),
        );
    },
  );

  router.patch('/:listingId/photos/:photoId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    const parsed = zUpdateListingPhotoRequest.safeParse(request.body);
    // minProperties: 1 is in the contract but not in the generated schema.
    if (!parsed.success || (parsed.data.isCover === undefined && parsed.data.tag === undefined)) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Send { "isCover": true } to make a photo the cover, or { "tag": ... } to label it.',
      );
    }

    response
      .status(200)
      .json(
        await photos.update(
          uuidParam(request.params.listingId),
          uuidParam(request.params.photoId),
          user.id,
          parsed.data,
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

/** ?kind=photo|floor_plan (default photo) and ?tag=…, a tag on photos only. */
function uploadOptions(query: Request['query']): { kind: ImageKind; tag: PhotoTag | null } {
  const kind = query.kind ?? 'photo';
  if (kind !== 'photo' && kind !== 'floor_plan') {
    throw new BadRequestError('INVALID_KIND', 'kind must be photo or floor_plan.');
  }
  if (query.tag === undefined) return { kind, tag: null };

  const tag = zListingPhotoTag.safeParse(query.tag);
  if (!tag.success) throw new BadRequestError('INVALID_TAG', 'That is not a photo tag we know.');
  if (kind === 'floor_plan') throw new BadRequestError('TAG_NOT_ALLOWED', 'A floor plan takes no tag.');
  return { kind, tag: tag.data };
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
