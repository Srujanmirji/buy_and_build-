import {
  zSettleWithdrawalRequest,
  zUpdateReferralAgentRequest,
  zUpdateReferralSettingsRequest,
} from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { ReferralService } from './referral.service.js';

type Referral = Pick<
  ReferralService,
  | 'checkCode'
  | 'getAgentStanding'
  | 'getAdminOverview'
  | 'getSummaryForUser'
  | 'requestWithdrawal'
  | 'settleWithdrawal'
  | 'updateAgent'
  | 'updateSettings'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'>;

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

  // ---- admin --------------------------------------------------------------
  // requireAdmin on every one. The client also hides these controls, but that
  // hides the button, not the endpoint.

  router.get('/agents/me', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await referral.getAgentStanding(user.id));
  });

  router.get('/codes/:agentCode', async (request, response) => {
    // Session-gated: the endpoint answers "does this code exist", which is
    // exactly the question someone walking the code space would ask.
    await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await referral.checkCode(request.params.agentCode));
  });

  router.get('/admin/overview', async (request, response) => {
    await identity.requireAdmin(readSessionCookie(request.get('cookie')));

    response.status(200).json(await referral.getAdminOverview());
  });

  router.patch('/admin/settings', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));
    const parsed = zUpdateReferralSettingsRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Provide a threshold or a pause flag');
    }

    response.status(200).json(await referral.updateSettings(parsed.data, admin.id));
  });

  router.patch('/admin/agents/:agentCode', async (request, response) => {
    // Who is doing this, not just whether they may — the audit log records it.
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));
    const parsed = zUpdateReferralAgentRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Provide isRedemptionBlocked or isRemoved');
    }

    response.status(200).json(await referral.updateAgent(request.params.agentCode, parsed.data, admin.id));
  });

  router.patch('/admin/withdrawals/:withdrawalId', async (request, response) => {
    const admin = await identity.requireAdmin(readSessionCookie(request.get('cookie')));
    const parsed = zSettleWithdrawalRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'status must be paid or rejected');
    }

    response
      .status(200)
      .json(await referral.settleWithdrawal(request.params.withdrawalId, parsed.data, admin.id));
  });

  return router;
}
