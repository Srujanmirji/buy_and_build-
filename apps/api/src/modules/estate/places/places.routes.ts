import { type Request, type RequestHandler, Router } from 'express';

import { NotFoundError } from '../../../platform/http/app-error.js';
import type { PlacesService } from './places.service.js';

type Places = Pick<PlacesService, 'cities' | 'city' | 'cityOrEmpty' | 'locality' | 'sitemap'>;

/** What places.repository.ts produces. Anything else is not a place. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function slugParam(value: string | undefined): string {
  if (value === undefined || value.length > 120 || !SLUG.test(value)) {
    throw new NotFoundError('PLACE_NOT_FOUND', 'No page for that place yet');
  }
  return value;
}

/**
 * Public, like search: these are the pages a stranger arrives on from a
 * search engine. Mounted under /v1/listings ahead of the photos and documents
 * routers, so `/places/...` is never read as a listing id.
 */
export function createPlacesRouter(
  places: Places,
  // City and locality pages change as listings come and go: minutes, not seconds.
  rareReadCache: RequestHandler = (_request, _response, next) => next(),
): Router {
  const router = Router();

  /** For the website's /sitemap.xml. Public, like everything it lists. */
  router.get('/sitemap', rareReadCache, async (_request, response) => {
    response.status(200).json(await places.sitemap());
  });

  router.get('/places', rareReadCache, async (_request, response) => {
    response.status(200).json(await places.cities());
  });

  router.get(
    '/places/:citySlug',
    rareReadCache,
    async (request: Request<{ citySlug: string }>, response) => {
      const citySlug = slugParam(request.params.citySlug);
      const isEmptyFine = request.query.ifMissing === 'empty';
      response.status(200).json(await (isEmptyFine ? places.cityOrEmpty(citySlug) : places.city(citySlug)));
    },
  );

  router.get(
    '/places/:citySlug/:localitySlug',
    rareReadCache,
    async (request: Request<{ citySlug: string; localitySlug: string }>, response) => {
      response
        .status(200)
        .json(
          await places.locality(
            slugParam(request.params.citySlug),
            slugParam(request.params.localitySlug),
          ),
        );
    },
  );

  return router;
}
