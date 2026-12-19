import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { BillingService } from './billing.service.js';

type Identity = Pick<IdentityService, 'requireUser'>;

/**
 * Paid membership, for the signed-in member only. The browser can ask to
 * start, look, or cancel; it can never say what was paid or what it costs.
 * Cashfree's own call to us is the webhook in orders.routes.ts.
 */
export function createBillingRouter(service: BillingService, identity: Identity): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response
      .status(200)
      .json(await service.membership(user.id, { refresh: request.query.refresh === 'true' }));
  });

  router.post('/subscribe', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.start(user));
  });

  router.post('/cancel', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.cancel(user.id));
  });

  return router;
}
