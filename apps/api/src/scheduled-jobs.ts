import type { Logger } from 'pino';

import type { BillingService } from './modules/billing/billing.service.js';
import type { EstateService } from './modules/estate/listings/listings.service.js';
import type { sweepAbandonedUploads } from './modules/estate/photos/listing-video.service.js';
import type { SavedSearchesService } from './modules/estate/saved-searches/saved-searches.service.js';
import { oneAtATime, type sweepFileDeletions } from './modules/files/file-deletions.js';
import type { IdentityRepository } from './modules/identity/identity.repository.js';
import type { OrdersService } from './modules/orders/orders.service.js';
import type { RefundsService } from './modules/orders/refunds.service.js';
import type { UnappliedPaymentsService } from './modules/orders/unapplied-payments.service.js';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export interface ScheduledJobServices {
  billing: Pick<BillingService, 'reconcile'>;
  orders: Pick<OrdersService, 'reconcilePendingPayments' | 'expireUnpaidOrders'>;
  refunds: Pick<RefundsService, 'reconcilePendingRefunds'>;
  unappliedPayments: Pick<UnappliedPaymentsService, 'reconcileRefunds'>;
  estate: Pick<EstateService, 'expireStaleListings'>;
  savedSearches: Pick<SavedSearchesService, 'runAlerts'>;
  identity: Pick<IdentityRepository, 'purgeExpiredSignIns'>;
  sweepUploads: () => ReturnType<typeof sweepAbandonedUploads>;
  sweepDeletions: () => ReturnType<typeof sweepFileDeletions>;
}

/**
 * Everything the API does on a timer. Production only: a local API must never
 * message real people from a laptop, whatever database it was pointed at.
 * Safe on every instance at once: each job is idempotent, or claims its rows in
 * the database before it acts.
 */
export function startScheduledJobs({
  isProduction,
  services,
  logger,
}: {
  isProduction: boolean;
  services: ScheduledJobServices;
  logger: Logger;
}): void {
  if (!isProduction) return;

  /** Runs `run` every `everyMs`, and once at `firstMs` when that is sooner. */
  const schedule = (job: string, run: () => Promise<void>, everyMs: number, firstMs?: number) => {
    // One run that fails, however it fails, is logged and the next still runs.
    const safely = () =>
      void Promise.resolve()
        .then(run)
        .catch((error: unknown) => logger.error({ err: error }, `${job} failed`));
    if (firstMs !== undefined) setTimeout(safely, firstMs).unref();
    setInterval(safely, everyMs).unref();
  };

  // Memberships whose webhook never reached us.
  schedule(
    'membership reconciliation',
    async () => {
      const { failures } = await services.billing.reconcile();
      for (const { error, id } of failures) {
        logger.error(
          { err: error, gatewaySubscriptionId: id },
          'membership reconciliation failed for one subscription',
        );
      }
    },
    10 * MINUTE_MS,
  );

  // Payments nobody reported: an order left pending after its buyer paid —
  // browser gone, webhook lost — is looked up at Cashfree and recorded.
  schedule(
    'payment reconciliation',
    async () => {
      const { failures, ...result } = await services.orders.reconcilePendingPayments();
      if (result.recorded > 0) logger.warn(result, 'payments recorded by reconciliation');
      for (const { error, id } of failures) {
        logger.error(
          { err: error, gatewayOrderId: id },
          'payment reconciliation failed for one order',
        );
      }
    },
    10 * MINUTE_MS,
  );

  // Refunds Cashfree settled without its webhook reaching us.
  schedule(
    'refund reconciliation',
    async () => {
      const { failures, ...result } = await services.refunds.reconcilePendingRefunds();
      if (result.settled > 0) logger.warn(result, 'refunds settled by reconciliation');
      for (const { error, id } of failures) {
        logger.error({ err: error, refundId: id }, 'refund reconciliation failed for one refund');
      }
    },
    10 * MINUTE_MS,
  );

  // The same for refunds of payments no order could take.
  schedule(
    'unapplied-payment refund reconciliation',
    async () => {
      const { failures, ...result } = await services.unappliedPayments.reconcileRefunds();
      if (result.settled > 0) {
        logger.warn(result, 'unapplied-payment refunds settled by reconciliation');
      }
      for (const { error, id } of failures) {
        logger.error(
          { err: error, refundId: id },
          'unapplied-payment refund reconciliation failed for one refund',
        );
      }
    },
    10 * MINUTE_MS,
  );

  // An order left unpaid for days is cancelled, after Cashfree is asked whether
  // it was paid after all. Each cancel is compare-and-set.
  schedule(
    'unpaid order expiry',
    async () => {
      const { failures, ...result } = await services.orders.expireUnpaidOrders();
      logger.info(result, 'unpaid orders expired');
      for (const { error, id } of failures) {
        logger.error({ err: error, orderCode: id }, 'unpaid order expiry failed for one order');
      }
    },
    DAY_MS,
    5 * MINUTE_MS,
  );

  // A live listing nobody confirms is reminded on day 53 and leaves search on day 60.
  schedule(
    'listing expiry',
    async () => {
      const { failures, ...result } = await services.estate.expireStaleListings();
      logger.info(result, 'stale listings reminded and expired');
      for (const { error, id } of failures) {
        logger.error({ err: error, listingCode: id }, 'listing expiry failed for one listing');
      }
    },
    DAY_MS,
    10 * MINUTE_MS,
  );

  schedule(
    'saved-search alerts',
    async () => {
      logger.info(await services.savedSearches.runAlerts(), 'saved-search alerts run');
    },
    HOUR_MS,
    2 * MINUTE_MS,
  );

  // Expired sessions, sign-in codes and stale attempt counters hold IP addresses
  // and phone numbers that are no use once expired.
  schedule(
    'sign-in purge',
    async () => {
      logger.info(await services.identity.purgeExpiredSignIns(), 'expired sign-in data purged');
    },
    DAY_MS,
    5 * MINUTE_MS,
  );

  // A pending video or voice-over upload untouched for a day is deleted with its
  // pieces, so half-sent files never pile up in storage.
  schedule(
    'abandoned upload sweep',
    async () => {
      const { failures, ...result } = await services.sweepUploads();
      logger.info(result, 'abandoned uploads swept');
      for (const { error, id } of failures) {
        logger.error({ err: error, uploadId: id }, 'abandoned upload sweep failed for one upload');
      }
    },
    HOUR_MS,
    15 * MINUTE_MS,
  );

  // Files whose row is gone (files.file_deletions): each is deleted from storage
  // and then forgotten. One still there a day later is an error for somebody to
  // look at: it may be a person's identity paper.
  schedule(
    'queued file deletion',
    oneAtATime(async () => {
      const { removed, failures } = await services.sweepDeletions();
      logger.info({ removed, failed: failures.length }, 'queued files deleted');
      for (const { error, storageKey, queuedAt } of failures) {
        const level = Date.now() - queuedAt.getTime() > DAY_MS ? 'error' : 'warn';
        logger[level]({ err: error, storageKey, queuedAt }, 'queued file still in storage');
      }
    }),
    HOUR_MS,
    20 * MINUTE_MS,
  );
}
