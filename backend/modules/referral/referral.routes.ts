import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { ReferralService } from './referral.service.js';

type Referral = Pick<ReferralService, 'getSummaryForUser' | 'requestWithdrawal'>;
type Identity = Pick<IdentityService, 'requireUser'>;

/**
 * Every route here resolves the agent from the session cookie.
 *
 * Nothing accepts an agent code or a user id from the caller: an endpoint that
 * did would let one agent read another's balance, or request a payout against
 * it.
 */
export function createReferralRouter(referral: Referral, identity: Identity): Router {
  const router = Router();

  router.get('/me', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await referral.getSummaryForUser(user.id));
  });

  router.post('/withdrawals', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(201).json(await referral.requestWithdrawal(user.id));
  });

  return router;
}
