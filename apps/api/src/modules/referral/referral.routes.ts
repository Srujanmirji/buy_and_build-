import {
  zSettleWithdrawalRequest,
  zUpdateReferralAgentRequest,
  zUpdateReferralSettingsRequest,
} from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import { clientIpKey } from '../../platform/http/client-ip.js';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { ReferralService } from './referral.service.js';

type Referral = Pick<
  ReferralService,
  | 'checkCode'
  | 'getAgentStanding'
  | 'getAdminOverview'
  | 'getPayoutAccount'
  | 'getSummaryForUser'
  | 'requestWithdrawal'
  | 'revealWithdrawalPayoutAccount'
  | 'setPayoutAccount'
  | 'settleWithdrawal'
  | 'updateAgent'
  | 'updateSettings'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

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
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await referral.getSummaryForUser(user.id));
  });

  router.get('/me/payout-account', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.set('Cache-Control', 'private, no-store');
    response.status(200).json(await referral.getPayoutAccount(user.id));
  });

  router.put('/me/payout-account', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body: unknown = request.body;

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Send the account name, number and IFSC.');
    }

    response
      .status(200)
      .json(
        await referral.setPayoutAccount(
          user,
          body as Record<string, unknown>,
          clientIpKey(request),
        ),
      );
  });

  router.post('/withdrawals', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(201).json(await referral.requestWithdrawal(user.id));
  });

  // ---- admin --------------------------------------------------------------
  // requireAdmin on every one. The client also hides these controls, but that
  // hides the button, not the endpoint.

  router.get('/agents/me', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await referral.getAgentStanding(user.id));
  });

  router.get('/codes/:agentCode', async (request, response) => {
    // Session-gated: the endpoint answers "does this code exist", which is
    // exactly the question someone walking the code space would ask.
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await referral.checkCode(request.params.agentCode, user.id));
  });

  router.get('/admin/overview', async (request, response) => {
    await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['finance'])
      : identity.requireAdmin(readSessionToken(request)));

    response.status(200).json(await referral.getAdminOverview());
  });

  router.patch('/admin/settings', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['head_admin'])
      : identity.requireAdmin(readSessionToken(request)));
    const parsed = zUpdateReferralSettingsRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Provide a threshold or a pause flag');
    }

    response.status(200).json(await referral.updateSettings(parsed.data, admin.id));
  });

  router.patch('/admin/agents/:agentCode', async (request, response) => {
    const parsed = zUpdateReferralAgentRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Provide isRedemptionBlocked or isRemoved');
    }

    // Blocking redemption is allowed for finance; removing/reinstating an agent is head_admin only.
    const required = parsed.data.isRemoved !== undefined ? (['head_admin'] as const) : (['finance'] as const);
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), required)
      : identity.requireAdmin(readSessionToken(request)));

    response.status(200).json(await referral.updateAgent(request.params.agentCode, parsed.data, admin.id));
  });

  router.get('/admin/withdrawals/:withdrawalId/payout-account', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['finance'])
      : identity.requireAdmin(readSessionToken(request)));
    if (!UUID.test(request.params.withdrawalId)) {
      throw new NotFoundError('WITHDRAWAL_PAYOUT_NOT_FOUND', 'No such withdrawal.');
    }

    // A full account number: never kept in the browser's cache.
    response.set('Cache-Control', 'private, no-store');
    response
      .status(200)
      .json(await referral.revealWithdrawalPayoutAccount(request.params.withdrawalId, admin.id));
  });

  router.patch('/admin/withdrawals/:withdrawalId', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['finance'])
      : identity.requireAdmin(readSessionToken(request)));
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
