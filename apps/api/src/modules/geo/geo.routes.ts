import { Router } from 'express';

import { BadRequestError } from '../../platform/http/app-error.js';
import type { GeoService } from './geo.service.js';

type Geo = Pick<GeoService, 'areas' | 'lookupPincode' | 'nearest' | 'suggest'>;

/** All public: choosing where you are should not require an account. */
export function createGeoRouter(geo: Geo): Router {
  const router = Router();

  router.get('/suggest', async (request, response) => {
    const query = typeof request.query.q === 'string' ? request.query.q : '';
    response.status(200).json(await geo.suggest(query));
  });

  router.get('/areas', async (request, response) => {
    const district = typeof request.query.district === 'string' ? request.query.district : '';
    const number = (value: unknown) =>
      typeof value === 'string' && value !== '' ? Number(value) : undefined;
    response
      .status(200)
      .json(await geo.areas(district, number(request.query.lat), number(request.query.lng)));
  });

  router.get('/nearest', async (request, response) => {
    const latitude = Number(request.query.lat);
    const longitude = Number(request.query.lng);
    response.status(200).json(await geo.nearest(latitude, longitude));
  });

  router.get('/pincodes/:pincode', async (request, response) => {
    const { pincode } = request.params;
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      throw new BadRequestError('INVALID_PINCODE', 'An Indian pincode is six digits');
    }

    response.status(200).json(await geo.lookupPincode(pincode));
  });

  return router;
}
