import express, { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { BadRequestError } from '../../platform/http/app-error.js';
import type { SellerService } from './seller.service.js';

type Identity = Pick<IdentityService, 'requireUser'>;

/** Matches the order and listing codes: BNB-SELLER-2026-123456. */
function newReference(): string {
  const year = new Date().getFullYear();
  return `BNB-SELLER-${year}-${Math.floor(100000 + Math.random() * 900000)}`;
}

export function createSellerRouter(service: SellerService, identity: Identity): Router {
  const router = Router();

  router.get('/applications/mine', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.mine(user.id));
  });

  /**
   * The catalogue, for an applicant choosing what to sell. Signed in only:
   * it is the seller's working list, not the shop window.
   */
  router.get('/applications/products', async (request, response) => {
    await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.catalogueForApplicant(request.query as Record<string, unknown>));
  });

  /** The shelves to browse it by. An applicant's and a seller's alike. */
  router.get('/shelves', async (request, response) => {
    await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.shelves());
  });

  router.post('/applications', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    // Signed in, so the application belongs to whoever is signed in. Taking the
    // account from the body would let anyone apply on someone else's behalf.
    const existing = await service.mine(user.id);
    const reference = existing?.referenceNumber ?? newReference();

    response.status(201).json(await service.submit(request.body, user.id, reference));
  });

  /**
   * The scans on the signed-in account's own application.
   *
   * Metadata only — name, size, when. The bytes come back through the admin
   * route and nowhere else: every path that can return an Aadhaar card is a
   * path that has to be right, so there is one of them.
   */
  router.get('/applications/documents', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.myDocuments(user.id));
  });

  /**
   * One scan, as the raw request body.
   *
   * Raw rather than multipart: Express parses neither, and this needs one file
   * per request with a type we already have to check against an allowlist.
   * That makes multipart a dependency bought for nothing. `express.json` above
   * only claims `application/json`, so these bodies reach here untouched.
   *
   * The 8MB ceiling is here as well as in the storage module. This one stops
   * the bytes arriving; that one stops them being written. A limit that only
   * exists after the upload completes is not a limit on the upload.
   */
  router.put(
    '/applications/documents/:kind',
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      limit: '8mb',
    }),
    async (request, response) => {
      const user = await identity.requireUser(readSessionToken(request));

      // Not a Buffer means express.raw declined the content type. Saying so
      // beats an empty-file error that reads as the applicant's fault.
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
          await service.saveDocument(
            user.id,
            request.params.kind,
            request.body,
            request.get('content-type') ?? '',
            name,
          ),
        );
    },
  );

  router.delete('/applications/documents/:id', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    await service.removeDocument(user.id, request.params.id);
    response.status(204).end();
  });

  /**
   * Everything a seller can do lives behind an approved application.
   *
   * `requireSeller` inside the service is the guard, not a check here: the
   * service is reachable from anywhere in the process, and a rule that only
   * exists in a route handler is a rule that the next caller skips.
   */
  router.get('/me', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.workspace(user.id));
  });

  router.get('/products', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.products(user.id, request.query));
  });

  router.put('/products', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.saveProducts(user.id, request.body));
  });

  router.post('/products/remove', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.removeProducts(user.id, request.body));
  });

  router.put('/pincodes', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response
      .status(200)
      .json({ pincodes: await service.replacePincodes(user.id, request.body) });
  });

  router.put('/delivery', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.setDeliveryTerms(user.id, request.body));
  });

  router.get('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.orders(user.id, request.query));
  });

  router.get('/statement', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.statement(user.id, request.query));
  });

  router.get('/enquiries', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.enquiries(user.id, request.query));
  });

  router.post('/enquiries/:enquiryId/status', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response
      .status(200)
      .json(await service.setEnquiryStatus(user.id, request.params.enquiryId, request.body));
  });

  router.post('/offers', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(201).json(await service.saveOffer(user.id, request.body));
  });

  return router;
}
