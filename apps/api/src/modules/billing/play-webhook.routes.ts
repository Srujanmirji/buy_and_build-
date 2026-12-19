import { Router } from 'express';

import { BadRequestError, ServiceUnavailableError } from '../../platform/http/app-error.js';
import { isGenuinePush, purchaseTokenIn, readPlayConfig } from '../payments/google-play.js';
import type { BillingService } from './billing.service.js';

export const PLAY_WEBHOOK_PATH = '/payments/google-play/webhook';

/**
 * Google Play telling us a subscription changed, through a Pub/Sub push.
 *
 * No session: Google is the caller, proved by the signed bearer token. The
 * body only names a purchase token; what happened to it is asked of Google
 * (BillingService.recordWebhook), so a repeated or reordered push is harmless.
 * Anything signed answers 200 so Pub/Sub stops retrying; a failure to look it
 * up throws, answers 500, and Pub/Sub tries again.
 */
export function createPlayWebhookRouter(billing: Pick<BillingService, 'recordWebhook'>): Router {
  const router = Router();

  router.post(PLAY_WEBHOOK_PATH, async (request, response) => {
    const config = readPlayConfig();
    if (!config?.push) {
      throw new ServiceUnavailableError(
        'WEBHOOK_NOT_CONFIGURED',
        'Google Play notifications are not switched on',
      );
    }
    if (!(await isGenuinePush(config, request.header('authorization')))) {
      throw new BadRequestError('INVALID_SIGNATURE', 'Not a notification from Google Play');
    }

    const token = purchaseTokenIn(config, request.body);
    if (token) await billing.recordWebhook(token);

    response.status(200).json({ received: true });
  });

  return router;
}
