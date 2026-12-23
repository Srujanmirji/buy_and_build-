import { type Request, type RequestHandler, Router } from 'express';

import { BadRequestError } from '../../platform/http/app-error.js';
import type { GeoService } from './geo.service.js';

type Geo = Pick<GeoService, 'areas' | 'lookupPincode' | 'nearest' | 'suggest'>;

/** All public: choosing where you are should not require an account. */
export function createGeoRouter(
  geo: Geo,
  // Pincode data changes only when an admin edits delivery areas.
  rareReadCache: RequestHandler = (_request, _response, next) => next(),
): Router {
  const router = Router();

  router.get('/suggest', rareReadCache, async (request, response) => {
    const query = typeof request.query.q === 'string' ? request.query.q : '';
    response.status(200).json(await geo.suggest(query));
  });

  router.get('/areas', rareReadCache, async (request, response) => {
    const district = typeof request.query.district === 'string' ? request.query.district : '';
    const number = (value: unknown) =>
      typeof value === 'string' && value !== '' ? Number(value) : undefined;
    response
      .status(200)
      .json(await geo.areas(district, number(request.query.lat), number(request.query.lng)));
  });

  router.get('/nearest', rareReadCache, async (request, response) => {
    const latitude = Number(request.query.lat);
    const longitude = Number(request.query.lng);
    response.status(200).json(await geo.nearest(latitude, longitude));
  });

  router.get(
    '/pincodes/:pincode',
    rareReadCache,
    async (request: Request<{ pincode: string }>, response) => {
      const { pincode } = request.params;
      if (!/^[1-9][0-9]{5}$/.test(pincode)) {
        throw new BadRequestError('INVALID_PINCODE', 'An Indian pincode is six digits');
      }

      const city = typeof request.query.city === 'string' ? request.query.city : undefined;
      response.status(200).json(await geo.lookupPincode(pincode, city));
    },
  );

  return router;
}
