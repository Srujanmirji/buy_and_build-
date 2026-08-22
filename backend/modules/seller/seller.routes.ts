import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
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
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await service.mine(user.id));
  });

  router.post('/applications', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    // Signed in, so the application belongs to whoever is signed in. Taking the
    // account from the body would let anyone apply on someone else's behalf.
    const existing = await service.mine(user.id);
    const reference = existing?.referenceNumber ?? newReference();

    response.status(201).json(await service.submit(request.body, user.id, reference));
  });

  return router;
}
