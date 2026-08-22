import { zConfirmPaymentRequest, zPlaceOrderRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { OrdersService } from './orders.service.js';

type Orders = Pick<
  OrdersService,
  'catalogue' | 'confirmPayment' | 'findMine' | 'listMine' | 'place' | 'startPayment'
>;
type Identity = Pick<IdentityService, 'requireUser'>;

export function createOrdersRouter(orders: Orders, identity: Identity): Router {
  const router = Router();

  // Public: the catalogue is what the materials page browses, signed in or not.
  router.get('/catalogue/skus', async (_request, response) => {
    response.status(200).json(await orders.catalogue());
  });

  router.post('/orders', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));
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
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await orders.listMine(user.id));
  });

  router.post('/orders/:orderCode/payment', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await orders.startPayment(request.params.orderCode, user.id));
  });

  // Before /orders/:orderCode, or "payment" is read as an order code.
  router.post('/orders/payment/confirm', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));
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
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await orders.findMine(request.params.orderCode, user.id));
  });

  return router;
}
