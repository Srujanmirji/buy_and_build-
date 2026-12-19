import { Router } from 'express';

import { BadRequestError } from '../../platform/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { PLAN_VALUES, type Plan } from './billing.schema.js';
import type { BillingService } from './billing.service.js';

/** Google's purchase tokens are a few hundred characters; this only stops absurd input. */
const MAX_PURCHASE_TOKEN = 2048;

type Identity = Pick<IdentityService, 'requireUser'>;

/** Which plan the request is about; the viewer plan when it says nothing. */
function readPlan(given: unknown): Plan {
  if (given === undefined) return 'viewer';
  const plan = PLAN_VALUES.find((value) => value === given);
  if (!plan) throw new BadRequestError('INVALID_PLAN', 'Say which plan: viewer or owner.');
  return plan;
}

/**
 * Paid membership, for the signed-in member only. The browser can ask to
 * start, look, or cancel; it can never say what was paid or what it costs.
 * Cashfree's own call to us is the webhook in orders.routes.ts.
 */
export function createBillingRouter(service: BillingService, identity: Identity): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(
      await service.membership(user.id, {
        refresh: request.query.refresh === 'true',
        plan: readPlan(request.query.plan),
      }),
    );
  });

  router.post('/subscribe', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.start(user, readPlan(request.query.plan)));
  });

  // The Android app, after buying from Google Play: hands over the purchase
  // token, which the server checks with Google. Neither price nor plan is believed.
  router.post('/play/verify', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = (request.body ?? {}) as { plan?: unknown; purchaseToken?: unknown };
    const token = body.purchaseToken;
    if (typeof token !== 'string' || token.length === 0 || token.length > MAX_PURCHASE_TOKEN) {
      throw new BadRequestError('INVALID_PURCHASE', 'Send the purchase token from Google Play.');
    }

    response
      .status(200)
      .json(await service.verifyPlay(user, { plan: readPlan(body.plan), purchaseToken: token }));
  });

  // The iOS app, after buying from the App Store: hands over the original
  // transaction id, which the server checks with Apple. Also what Restore
  // Purchases sends. Neither price nor plan is believed.
  router.post('/apple/verify', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = (request.body ?? {}) as { originalTransactionId?: unknown; plan?: unknown };
    const id = body.originalTransactionId;
    if (typeof id !== 'string' || !/^\d{1,32}$/.test(id)) {
      throw new BadRequestError(
        'INVALID_PURCHASE',
        'Send the original transaction id from the App Store.',
      );
    }

    response
      .status(200)
      .json(
        await service.verifyApple(user, { originalTransactionId: id, plan: readPlan(body.plan) }),
      );
  });

  router.post('/cancel', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json(await service.cancel(user.id, readPlan(request.query.plan)));
  });

  return router;
}
