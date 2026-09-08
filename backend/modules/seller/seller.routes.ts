import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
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

  router.post('/applications', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    // Signed in, so the application belongs to whoever is signed in. Taking the
    // account from the body would let anyone apply on someone else's behalf.
    const existing = await service.mine(user.id);
    const reference = existing?.referenceNumber ?? newReference();

    response.status(201).json(await service.submit(request.body, user.id, reference));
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

  router.post('/offers', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(201).json(await service.saveOffer(user.id, request.body));
  });

  return router;
}
