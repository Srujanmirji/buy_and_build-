import type { Refund } from '@buybuild/contracts/types';
import { zRefundRequest } from '@buybuild/contracts/schemas';

import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import {
  CashfreeError,
  createCashfreeRefund,
  getCashfreeRefund,
  readCashfreeConfig,
  type CashfreeConfig,
  type CashfreeRefund,
  type ReconcileFailure,
} from '../payments/cashfree.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { orderRefunded, orderRefundedToSeller } from '../notifications/order-messages.js';
import type { RefundRow, RefundsRepository } from './refunds.repository.js';
import type { UnappliedPaymentsService } from './unapplied-payments.service.js';

type Repository = Pick<RefundsRepository, 'listPending' | 'open' | 'settle'>;

/** A refund Cashfree has not settled after this long is asked about directly. */
const RECONCILE_AFTER_MS = 10 * 60 * 1000;
const RECONCILE_BATCH = 50;

/** Cashfree's `refund_note` is capped; the full reason stays in our row. */
const CASHFREE_NOTE_MAX = 100;

function toRefund(row: RefundRow, orderCode: string): Refund {
  return {
    amountPaise: Number(row.amountPaise),
    createdAt: row.createdAt.toISOString(),
    failureReason: row.failureReason,
    orderCode,
    reason: row.reason,
    refundId: row.refundId,
    settledAt: row.settledAt?.toISOString() ?? null,
    status: row.status,
  };
}

/**
 * Money back to a buyer, through the gateway that took it.
 *
 * Admin-only, and every refund is written down before Cashfree is asked, so
 * there is never money out that we have no row for. Cashfree's answer — on the
 * request, by webhook, or when the reconciler asks — settles the row once.
 */
export class RefundsService {
  constructor(
    private readonly repository: Repository,
    /** Optional so existing tests construct the service unchanged. Absent, refunds notify nobody. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    /**
     * Refunds of payments no order could take come back through the same
     * webhook. Optional for the same reason; absent, those are not settled.
     */
    private readonly unapplied?: Pick<UnappliedPaymentsService, 'recordRefundUpdate'>,
  ) {}

  async refund(orderCode: string, body: unknown, adminUserId: string): Promise<Refund> {
    const parsed = zRefundRequest.safeParse(body);
    if (!parsed.success || !Number.isInteger(parsed.data.amountPaise)) {
      throw new BadRequestError(
        'INVALID_REFUND',
        'A refund needs a whole number of paise above zero, a reason of 3 to 200 characters and a refund id.',
      );
    }

    const config = readCashfreeConfig();
    if (!config) {
      throw new ConflictError('PAYMENT_NOT_CONFIGURED', 'Online payment is not switched on yet.');
    }

    const reason = parsed.data.reason.trim();
    const opened = await this.repository.open({
      amountPaise: parsed.data.amountPaise,
      orderCode,
      reason,
      refundId: parsed.data.refundId,
      requestedBy: adminUserId,
    });

    if (!opened.ok) {
      if (opened.refusal === 'NOT_FOUND')
        throw new NotFoundError('ORDER_NOT_FOUND', 'No such order');
      if (opened.refusal === 'ID_REUSED') {
        throw new ConflictError(
          'REFUND_ID_REUSED',
          'This refund was already sent for a different order or amount. Start a new refund instead.',
        );
      }
      if (opened.refusal === 'NOT_REFUNDABLE') {
        throw new ConflictError(
          'NOT_REFUNDABLE',
          'Only an order paid online, and not already fully refunded, can be refunded here.',
        );
      }
      throw new ConflictError(
        'OVER_REFUND',
        `That is more than is left to refund (${opened.refundablePaise ?? 0} paise).`,
      );
    }

    const { gatewayOrderId, refund } = opened;
    // A retry of a refund that already ended gets that ending back. One still
    // pending is sent again with the same id: Cashfree makes it if the first
    // try never arrived, and answers 409 if it did.
    if (refund.status !== 'pending') return toRefund(refund, orderCode);
    let answer: CashfreeRefund;
    try {
      answer = await createCashfreeRefund(config, {
        amountPaise: Number(refund.amountPaise),
        note: reason.slice(0, CASHFREE_NOTE_MAX),
        orderId: gatewayOrderId,
        refundId: refund.refundId,
      });
    } catch (error) {
      // Cashfree said no outright: nothing was refunded, so the row is
      // settled as failed and the amount is free to refund again. A 409 means
      // it already has this refund; a timeout or 5xx may have made it. Both
      // stay pending for the reconciler, which asks rather than guesses.
      if (
        error instanceof CashfreeError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 409
      ) {
        const failed = await this.repository.settle(refund.refundId, {
          cfRefundId: null,
          failureReason: error.message.slice(0, 300),
          status: 'failed',
        });
        return toRefund(failed ?? refund, orderCode);
      }
      return toRefund(refund, orderCode);
    }

    return toRefund((await this.record(answer)) ?? refund, orderCode);
  }

  /** A refund a verified webhook reports. Settling twice is a no-op. */
  async recordWebhookRefund(update: CashfreeRefund): Promise<void> {
    // Not an order refund of ours: perhaps one of a payment no order could take.
    if ((await this.record(update)) === null) await this.unapplied?.recordRefundUpdate(update);
  }

  /**
   * Asks Cashfree about refunds still pending after a while.
   *
   * Each refund is asked about on its own: one Cashfree error is reported in
   * `failures` and tried again next run. The oldest refund is asked first, so
   * one that always fails would otherwise hold up every refund behind it.
   */
  async reconcilePendingRefunds(
    now = new Date(),
  ): Promise<{ checked: number; failures: ReconcileFailure[]; settled: number }> {
    const config = readCashfreeConfig();
    if (!config) return { checked: 0, failures: [], settled: 0 };

    const pending = await this.repository.listPending(
      new Date(now.getTime() - RECONCILE_AFTER_MS),
      RECONCILE_BATCH,
    );
    let settled = 0;
    const failures: ReconcileFailure[] = [];
    for (const { gatewayOrderId, refundId } of pending) {
      if (!gatewayOrderId) continue;
      try {
        if (await this.reconcile(config, gatewayOrderId, refundId)) settled += 1;
      } catch (error) {
        failures.push({ error, id: refundId });
      }
    }
    return { checked: pending.length, failures, settled };
  }

  private async reconcile(config: CashfreeConfig, gatewayOrderId: string, refundId: string) {
    try {
      return (
        (await this.record(await getCashfreeRefund(config, gatewayOrderId, refundId))) !== null
      );
    } catch (error) {
      // Cashfree has never heard of it: the request that opened it never
      // arrived, so no money moved.
      if (error instanceof CashfreeError && error.status === 404) {
        const failed = await this.repository.settle(refundId, {
          cfRefundId: null,
          failureReason: 'Cashfree has no record of this refund.',
          status: 'failed',
        });
        return failed !== null;
      }
      throw error;
    }
  }

  /**
   * Settles a refund Cashfree has decided on. One that went through tells the
   * buyer and the seller inside the same transaction, so whichever of the
   * request, the webhook and the reconciler settles it, they hear once.
   */
  private async record(update: CashfreeRefund): Promise<RefundRow | null> {
    if (update.state === 'pending') return null;
    const notifications = this.notifications;
    return this.repository.settle(
      update.refundId,
      {
        cfRefundId: update.cfRefundId,
        failureReason: update.description,
        status: update.state,
      },
      notifications &&
        (async (tx, audience, refund) => {
          await notifications.record(tx, orderRefunded(audience, refund));
          const seller = orderRefundedToSeller(audience, refund);
          if (seller) await notifications.record(tx, seller);
        }),
    );
  }
}
