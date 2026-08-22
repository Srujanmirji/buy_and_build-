import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { AdminRepository } from './admin.repository.js';
import type { AuditRepository } from './audit.repository.js';

type Identity = Pick<IdentityService, 'requireAdmin'>;

/** Admin-gated server-side. Hiding the tab only ever hid the tab. */
export function createAdminRouter(
  repository: AdminRepository,
  identity: Identity,
  audit: Pick<AuditRepository, 'list'>,
): Router {
  const router = Router();

  router.get('/overview', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await repository.getOverview());
  });

  router.get('/kyc-queue', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await repository.listPendingKyc());
  });

  router.get('/audit-log', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await audit.list());
  });

  return router;
}
