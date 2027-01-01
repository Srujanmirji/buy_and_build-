import { Router, type RequestHandler } from 'express';
import { zMaterialEnquiryListRequest, zMaterialEnquiryRequest } from '@buybuild/contracts/schemas';

import { BadRequestError } from '../../platform/http/app-error.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { IdentityService } from '../identity/identity.service.js';
import type { MaterialEnquiriesService } from './material-enquiries.service.js';
import type { OrderingService } from './ordering.service.js';
import type { ShopsService } from './shops.service.js';

/**
 * The materials marketplace while ordering is switched off: who sells near
 * the buyer, what each sells as price ranges, and an enquiry to call back.
 * Mounted under /v1 beside the catalogue.
 */
export function createMaterialsRouter(
  shops: Pick<ShopsService, 'sellersNearby' | 'sellerShop' | 'sellersStocking' | 'productOptions'>,
  enquiries: Pick<MaterialEnquiriesService, 'listMine' | 'send' | 'sendList'>,
  identity: Pick<IdentityService, 'requireUser'>,
  ordering: Pick<OrderingService, 'getPublic'>,
  // Public, the same for every viewer, keyed by URL: safe to cache.
  publicReadCache: RequestHandler = (_request, _response, next) => next(),
): Router {
  const router = Router();

  router.get('/catalogue/sellers', publicReadCache, async (request, response) => {
    response.status(200).json(await shops.sellersNearby(request.query));
  });

  router.get('/catalogue/sellers/:sellerId', publicReadCache, async (request, response) => {
    response.status(200).json(await shops.sellerShop(String(request.params.sellerId), request.query));
  });

  router.get('/catalogue/skus/:skuCode/sellers', publicReadCache, async (request, response) => {
    response.status(200).json(await shops.sellersStocking(String(request.params.skuCode), request.query));
  });

  router.get('/catalogue/skus/:skuCode/options', publicReadCache, async (request, response) => {
    response.status(200).json(await shops.productOptions(String(request.params.skuCode)));
  });

  // Not cached: a page that says ordering is open when it has closed offers a
  // checkout the server then refuses.
  router.get('/materials/ordering', async (_request, response) => {
    response.status(200).set('Cache-Control', 'no-store').json(await ordering.getPublic());
  });

  router.get('/materials/enquiries', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await enquiries.listMine(user.id, request.query));
  });

  router.post('/materials/enquiries', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zMaterialEnquiryRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'An enquiry needs a pincode and 1 to 5 sellers, with an optional product, quantity and message.',
      );
    }

    response.status(201).json(await enquiries.send(user.id, parsed.data));
  });

  router.post('/materials/enquiry-lists', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zMaterialEnquiryListRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'A list needs a pincode, 1 to 5 sellers and 1 to 20 products, with an optional message.',
      );
    }

    response.status(201).json(await enquiries.sendList(user.id, parsed.data));
  });

  return router;
}
