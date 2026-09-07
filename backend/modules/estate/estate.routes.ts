import { zModerateListingRequest, zSubmitListingRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { EstateService } from './estate.service.js';

type Estate = Pick<
  EstateService,
  'findPublic' | 'listMine' | 'moderate' | 'moderationQueue' | 'search' | 'submit'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'>;

export function createEstateRouter(estate: Estate, identity: Identity): Router {
  const router = Router();

  /**
   * Public browse. Declared before '/' so the authenticated my-listings route
   * below never shadows it.
   */
  router.get('/search', async (request, response) => {
    const query = request.query as Record<string, string | undefined>;
    /** A budget bound only counts if it is a whole, non-negative number. */
    const asPaise = (value: string | undefined) => {
      const paise = Number(value);
      return value !== undefined && Number.isInteger(paise) && paise >= 0 ? paise : undefined;
    };

    const asEnum = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
      value !== undefined && (allowed as readonly string[]).includes(value)
        ? (value as T)
        : undefined;

    response.status(200).json(
      await estate.search({
        city: query.city?.trim() || undefined,
        q: query.q?.trim() || undefined,
        purpose: asEnum(query.purpose, ['sale', 'rent'] as const),
        propertyType: asEnum(query.propertyType, [
          'apartment', 'villa', 'plot', 'commercial_office',
          'commercial_shop', 'warehouse', 'industrial', 'agricultural',
        ] as const),
        sort: asEnum(query.sort, ['recent', 'price_low_high', 'price_high_low'] as const),
        minPricePaise: asPaise(query.minPricePaise),
        maxPricePaise: asPaise(query.maxPricePaise),
        limit: Number.isFinite(Number(query.limit)) ? Number(query.limit) : undefined,
      }),
    );
  });

  router.get('/public/:listingCode', async (request, response) => {
    response.status(200).json(await estate.findPublic(request.params.listingCode));
  });

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zSubmitListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid listing');
    }

    response.status(201).json(await estate.submit(parsed.data, user.id));
  });

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await estate.listMine(user.id));
  });

  router.get('/admin/queue', async (request, response) => {
    await identity.requireAdmin(readSessionToken(request));

    response.status(200).json(await estate.moderationQueue());
  });

  router.patch('/admin/:listingId/moderate', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionToken(request));
    const parsed = zModerateListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'decision must be approve or reject');
    }

    response
      .status(200)
      .json(await estate.moderate(request.params.listingId, parsed.data, admin.id));
  });

  return router;
}
