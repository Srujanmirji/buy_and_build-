import {
  zReviewListingDocumentsRequest,
  zSetListingVerificationRequest,
} from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { uploadBody } from '../../../platform/http/upload-body.js';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { sendStream } from '../../../platform/http/send-stream.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { ListingDocumentsService } from './listing-documents.service.js';

type Documents = Pick<
  ListingDocumentsService,
  'file' | 'listForReview' | 'listMine' | 'review' | 'save' | 'verify'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed id is a missing thing, not a database error. */
function uuidParam(value: string | undefined): string {
  if (value === undefined || !UUID.test(value)) {
    throw new NotFoundError('NOT_FOUND', 'Not found.');
  }
  return value;
}

/** Mounted under /v1/listings, beside the estate and photos routers. */
export function createListingDocumentsRouter(documents: Documents, identity: Identity): Router {
  const router = Router();

  /**
   * The file. Declared first so `/documents/:id` is never read as a listing id
   * followed by "documents".
   *
   * Unlike a photo this always needs a session: these are deeds and
   * authorisation letters, not pictures of a kitchen.
   */
  router.get('/documents/:documentId', async (request, response) => {
    const viewer = await identity.requireUser(readSessionToken(request));
    const file = await documents.file(uuidParam(request.params.documentId), viewer);

    response.status(200).set({
      'Content-Type': file.contentType,
      'Content-Length': String(file.sizeBytes),
      // The type is ours, from storage's allowlist; never let a browser guess.
      'X-Content-Type-Options': 'nosniff',
      // Shown in a reviewer's browser rather than downloaded blindly, but
      // never by a shared cache.
      'Content-Disposition': `inline; filename="${encodeURIComponent(file.fileName)}"`,
      'Cache-Control': 'private, no-store',
    });
    await sendStream(file.stream, response);
  });

  const requireModerator = (token: string | undefined) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(token, ['moderator'])
      : identity.requireAdmin(token);

  router.get('/admin/:listingId/documents', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));

    response
      .status(200)
      .json(await documents.listForReview(uuidParam(request.params.listingId), admin.id));
  });

  router.patch('/admin/:listingId/verification', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const parsed = zSetListingVerificationRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'isVerified must be true or false');
    }

    response
      .status(200)
      .json(
        await documents.verify(
          uuidParam(request.params.listingId),
          parsed.data.isVerified,
          admin.id,
          parsed.data.reason,
        ),
      );
  });

  router.post('/admin/:listingId/documents/review', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const parsed = zReviewListingDocumentsRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Give an outcome and a reason of 3 to 300 characters.');
    }

    response
      .status(200)
      .json(
        await documents.review(
          uuidParam(request.params.listingId),
          parsed.data.outcome,
          parsed.data.reason,
          admin.id,
        ),
      );
  });

  router.get('/:listingId/documents', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response
      .status(200)
      .json(await documents.listMine(uuidParam(request.params.listingId), user.id));
  });

  /**
   * One file as the raw request body — the same choice as photos and KYC
   * uploads, and for the same reason: one file per request needs no multipart
   * dependency. The 8MB limit here stops the bytes arriving; storage stops
   * them being written.
   */
  router.put(
    '/:listingId/documents/:kind',
    uploadBody(
      (request) => identity.requireUser(readSessionToken(request)),
      { type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], limit: '8mb' },
    ),
    async (request, response) => {
      const user = await identity.requireUser(readSessionToken(request));

      // Not a Buffer means express.raw declined the content type. Saying so
      // beats an empty-file error that reads as the poster's fault.
      if (!Buffer.isBuffer(request.body)) {
        throw new BadRequestError(
          'FILE_TYPE_NOT_ALLOWED',
          'Send the file as JPEG, PNG, WebP or PDF, with a matching Content-Type.',
        );
      }

      const name = typeof request.query.name === 'string' ? request.query.name : 'document';

      response
        .status(200)
        .json(
          await documents.save(
            uuidParam(request.params.listingId),
            user.id,
            request.params.kind,
            request.body,
            request.get('content-type') ?? '',
            name,
          ),
        );
    },
  );

  return router;
}
