import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { PremiumService } from './premium.service.js';

type Identity = Pick<IdentityService, 'requireUser'>;

/**
 * Who is asking, when the answer is allowed to be "nobody".
 *
 * The premium endpoint is public — a signed-out visitor still needs the price
 * to render the banner — but a signed-in one also gets their unread price
 * notice. An expired session must degrade to a visitor, not a 401.
 */
async function whoever(identity: Identity, cookie: string | undefined) {
  if (cookie === undefined) return undefined;

  try {
    return (await identity.requireUser(cookie)).id;
  } catch {
    return undefined;
  }
}

export function createPremiumRouter(service: PremiumService, identity: Identity): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const userId = await whoever(identity, readSessionCookie(request.get('cookie')));

    response.status(200).json(await service.getPublic(userId));
  });

  router.post('/notice/ack', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    await service.acknowledgeNotice(user.id);
    response.status(204).end();
  });

  return router;
}
