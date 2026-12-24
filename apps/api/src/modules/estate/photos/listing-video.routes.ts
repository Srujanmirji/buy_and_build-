import { Router } from 'express';

import { uploadBody } from '../../../platform/http/upload-body.js';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { sendStream } from '../../../platform/http/send-stream.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import { VIDEO_PIECE_BYTES, type ListingVideoService } from './listing-video.service.js';

type Videos = Pick<ListingVideoService, 'complete' | 'file' | 'mine' | 'piece' | 'remove' | 'size' | 'start'>;
type Identity = Pick<IdentityService, 'requireUser'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidParam(value: string | undefined): string {
  if (value === undefined || !UUID.test(value)) throw new NotFoundError('NOT_FOUND', 'Not found.');
  return value;
}

/** "bytes=START-" or "bytes=START-END" against a file of `size`; null when absent or unusable. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null {
  const match = header?.match(/^bytes=(\d+)-(\d*)$/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  return start <= end && start < size ? { start, end } : null;
}

/**
 * `single` is the path under a listing (`video`, `voice-over`); `files` is
 * where finished files are served (`videos`, `voice-overs`).
 */
export function createListingVideoRouter(
  videos: Videos,
  identity: Identity,
  paths: { single: string; files: string } = { single: 'video', files: 'videos' },
): Router {
  const router = Router();
  const { single, files } = paths;

  /**
   * The video itself, with byte ranges: Safari will not play a video it cannot
   * seek, and every player asks for ranges as it streams. Declared first so
   * `/videos/:id` is never read as a listing id.
   */
  router.get(`/${files}/:videoId`, async (request, response) => {
    const videoId = uuidParam(request.params.videoId);
    const token = readSessionToken(request);
    const viewer = token ? await identity.requireUser(token).catch(() => null) : null;
    const cacheControl = viewer ? 'private, max-age=300' : 'public, max-age=86400';

    const size = await videos.size(videoId, viewer);
    const range = parseRange(request.get('range'), size);
    if (request.get('range') && range === null) {
      response.status(416).set('Content-Range', `bytes */${size}`).end();
      return;
    }

    const file = await videos.file(videoId, viewer, range ?? undefined);
    response.status(range ? 206 : 200).set({
      'Content-Type': file.contentType,
      'Content-Length': String(range ? range.end - range.start + 1 : file.sizeBytes),
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': cacheControl,
      ...(range ? { 'Content-Range': `bytes ${range.start}-${range.end}/${size}` } : {}),
    });
    await sendStream(file.stream, response);
  });

  router.get(`/:listingId/${single}`, async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await videos.mine(uuidParam(request.params.listingId), user.id));
  });

  router.delete(`/:listingId/${single}`, async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    await videos.remove(uuidParam(request.params.listingId), user.id);
    response.status(204).end();
  });

  router.post(`/:listingId/${single}/uploads`, async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = (request.body ?? {}) as Record<string, unknown>;
    response
      .status(201)
      .json(await videos.start(uuidParam(request.params.listingId), user.id, body as { contentType: unknown; sizeBytes: unknown }));
  });

  /** One piece as the raw body. The limit stops a bigger one arriving at all. */
  router.put(
    `/:listingId/${single}/uploads/:uploadId/pieces/:index`,
    uploadBody(
      (request) => identity.requireUser(readSessionToken(request)),
      { type: 'application/octet-stream', limit: VIDEO_PIECE_BYTES },
    ),
    async (request, response) => {
      const user = await identity.requireUser(readSessionToken(request));
      if (!Buffer.isBuffer(request.body)) {
        throw new BadRequestError('PIECE_INVALID', 'Send the piece as application/octet-stream.');
      }
      await videos.piece(
        uuidParam(request.params.listingId),
        user.id,
        uuidParam(request.params.uploadId),
        Number(request.params.index),
        request.body,
      );
      response.status(204).end();
    },
  );

  router.post(`/:listingId/${single}/uploads/:uploadId/complete`, async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response
      .status(200)
      .json(await videos.complete(uuidParam(request.params.listingId), user.id, uuidParam(request.params.uploadId)));
  });

  return router;
}
