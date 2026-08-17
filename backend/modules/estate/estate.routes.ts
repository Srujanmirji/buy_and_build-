import { zModerateListingRequest, zSubmitListingRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { EstateService } from './estate.service.js';

type Estate = Pick<EstateService, 'listMine' | 'moderate' | 'moderationQueue' | 'submit'>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'>;

export function createEstateRouter(estate: Estate, identity: Identity): Router {
  const router = Router();

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));
    const parsed = zSubmitListingRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid listing');
    }

    response.status(201).json(await estate.submit(parsed.data, user.id));
  });

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await estate.listMine(user.id));
  });

  router.get('/admin/queue', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await estate.moderationQueue());
  });

  router.patch('/admin/:listingId/moderate', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));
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
