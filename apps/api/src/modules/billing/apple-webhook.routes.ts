import { Router } from 'express';

import { BadRequestError, ServiceUnavailableError } from '../../platform/http/app-error.js';
import { isNotification, originalTransactionIdIn, readAppleConfig } from '../payments/apple-iap.js';
import type { BillingService } from './billing.service.js';

export const APPLE_WEBHOOK_PATH = '/payments/apple/webhook';

/**
 * The App Store telling us a subscription changed (App Store Server
 * Notifications V2).
 *
 * No session, and nothing to authenticate: the body only names a subscription
 * (BillingService.recordWebhook), and what happened to it is asked of Apple
 * with our own key, and only for a subscription we already hold. A forged,
 * repeated or reordered notification can at worst cause one such lookup.
 * Anything decodable answers 200 so Apple stops retrying; a failure to look it
 * up throws, answers 500, and Apple tries again.
 */
export function createAppleWebhookRouter(billing: Pick<BillingService, 'recordWebhook'>): Router {
  const router = Router();

  router.post(APPLE_WEBHOOK_PATH, async (request, response) => {
    const config = readAppleConfig();
    if (!config) {
      throw new ServiceUnavailableError(
        'WEBHOOK_NOT_CONFIGURED',
        'App Store notifications are not switched on',
      );
    }
    if (!isNotification(request.body)) {
      throw new BadRequestError('INVALID_NOTIFICATION', 'Not an App Store notification');
    }

    const id = originalTransactionIdIn(config, request.body);
    if (id) await billing.recordWebhook(id);

    response.status(200).json({ received: true });
  });

  return router;
}
