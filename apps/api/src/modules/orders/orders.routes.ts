import { zConfirmPaymentRequest, zPlaceOrderRequest } from '@buybuild/contracts/schemas';
import { type RequestHandler, Router } from 'express';

import { BadRequestError } from '../../platform/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { CatalogueService } from '../catalogue/catalogue.service.js';
import type { OrdersService } from './orders.service.js';

type Orders = Pick<
  OrdersService,
  'catalogue' | 'confirmPayment' | 'findMine' | 'listMine' | 'place' | 'startPayment'
>;
type Identity = Pick<IdentityService, 'requireUser'>;
type Catalogue = Pick<CatalogueService, 'categories'>;

export function createOrdersRouter(
  orders: Orders,
  identity: Identity,
  catalogue: Catalogue,
  // Public, the same for every viewer, keyed by URL: safe to cache. A price
  // edit reaches the shelf within the TTL; checkout always prices from the DB.
  publicReadCache: RequestHandler = (_request, _response, next) => next(),
  // Categories change when an admin edits them.
  rareReadCache: RequestHandler = (_request, _response, next) => next(),
): Router {
  const router = Router();

  // Public: the catalogue is what the materials page browses, signed in or not.
  // The body stays a bare array so builds already installed keep working; the
  // total rides in a header for clients that page with limit/offset.
  router.get('/catalogue/skus', publicReadCache, async (request, response) => {
    const { items, total } = await orders.catalogue(request.query);

    response.status(200).setHeader('X-Total-Count', String(total)).json(items);
  });

  // Public for the same reason, and no longer a fixed list — the admin
  // maintains it, so a client renders what it is given.
  router.get('/catalogue/categories', rareReadCache, async (_request, response) => {
    response.status(200).json(await catalogue.categories());
  });

  router.post('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zPlaceOrderRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Request body is not a valid order — it needs items and a delivery address',
      );
    }

    response.status(201).json(await orders.place(parsed.data, user.id));
  });

  router.get('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await orders.listMine(user.id));
  });

  router.post('/orders/:orderCode/payment', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await orders.startPayment(request.params.orderCode, user.id));
  });

  // Before /orders/:orderCode, or "payment" is read as an order code.
  router.post('/orders/payment/confirm', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zConfirmPaymentRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'A confirmation needs the Razorpay order id, payment id and signature',
      );
    }

    response.status(200).json(await orders.confirmPayment(parsed.data, user.id));
  });

  router.get('/orders/:orderCode', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await orders.findMine(request.params.orderCode, user.id));
  });

  return router;
}
