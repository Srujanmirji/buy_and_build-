import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { DeliveryService } from './delivery.service.js';

type Delivery = Pick<DeliveryService, 'deliver' | 'dispatch' | 'myWork'>;
type Identity = Pick<IdentityService, 'requireUser'>;

export function createDeliveryRouter(delivery: Delivery, identity: Identity): Router {
  const router = Router();

  router.get('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await delivery.myWork(user));
  });

  router.post('/orders/:orderCode/dispatch', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await delivery.dispatch(user, request.params.orderCode));
  });

  router.post('/orders/:orderCode/deliver', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response
      .status(200)
      .json(await delivery.deliver(user, request.params.orderCode, request.body));
  });

  return router;
}
