import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { SupportService } from './support.service.js';

type Identity = Pick<IdentityService, 'requireUser'>;

function newReference(): string {
  return `BNB-HELP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
}

/**
 * Asking for help does not require an account.
 *
 * The person who most needs support is often the one who cannot sign in — a
 * failed payment, a locked number, an account they cannot reach. Requiring a
 * session here would turn away exactly those people.
 *
 * The session is still read when there is one, so a ticket from a signed-in
 * customer can be tied to their account.
 */
export function createSupportRouter(service: SupportService, identity: Identity): Router {
  const router = Router();

  router.post('/tickets', async (request, response) => {
    let userId: string | null = null;

    try {
      userId = (await identity.requireUser(readSessionToken(request))).id;
    } catch {
      // Signed out, or an expired session. Neither is a reason to refuse help.
    }

    response.status(201).json(await service.open(request.body, userId, newReference()));
  });

  return router;
}
