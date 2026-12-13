import type { UnappliedPayment } from '@buybuild/contracts/types';
import { zResolveUnappliedPaymentRequest } from '@buybuild/contracts/schemas';
import type { Logger } from 'pino';

import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { orderRefunded, paymentUnapplied } from '../notifications/order-messages.js';
import {
  CashfreeError,
  createCashfreeRefund,
  getCashfreeRefund,
  readCashfreeConfig,
  type CashfreeRefund,
  type ReconcileFailure,
} from '../payments/cashfree.js';
import { orderAudience } from './orders.repository.js';
import type { HeldPayment, UnappliedPaymentsRepository } from './unapplied-payments.repository.js';

type Repository = Pick<
  UnappliedPaymentsRepository,
  | 'findById'
  | 'hold'
  | 'listActive'
  | 'listRefunding'
  | 'markChecked'
  | 'resolve'
  | 'settleRefund'
  | 'startRefund'
>;

/** The admin list is a work queue, not an archive. */
const LIST_LIMIT = 200;
/** A refund Cashfree hasn't settled after this long is asked about directly. */
const RECONCILE_AFTER_MS = 10 * 60 * 1000;
const RECONCILE_BATCH = 50;
const REFUND_NOTE = 'Payment that could not be applied to its order';

function toUnappliedPayment(held: HeldPayment): UnappliedPayment {
  return {
    id: held.id,
    orderCode: held.orderCode,
    amountPaise: Number(held.amountPaise),
    reason: held.reason,
    status: held.status,
    refundAttempts: held.refundAttempts,
    refundFailure: held.refundFailure,
    createdAt: held.createdAt.toISOString(),
    settledAt: held.settledAt?.toISOString() ?? null,
  };
}

/**
 * Money Cashfree took that no order could take: a payment after the order was
 * cancelled, on an earlier attempt, for a different amount, or a second one.
 *
 * Held once per payment and the buyer told; staff give it back, through the
 * Cashfree order it was paid on, from Payments to refund. Never automatically:
 * whether Cashfree refunds a payment on a terminated order, and allows two
 * payments on one, are not yet tested against its sandbox.
 */
export class UnappliedPaymentsService {
  constructor(
    private readonly repository: Repository,
    /** Optional so tests construct it bare. Absent, nobody is told. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    private readonly logger?: Pick<Logger, 'error'>,
  ) {}

  /**
   * Holds a payment its order can't take. True when it is held (now or
   * before); false when the order can take it after all, or it is the order's
   * own payment reported again.
   */
  async hold(
    gatewayOrderId: string,
    payment: { amountPaise: number; paymentId: string },
  ): Promise<boolean> {
    const notifications = this.notifications;
    const held = await this.repository.hold(
      gatewayOrderId,
      payment,
      notifications &&
        (async (tx, row) => {
          if (row.orderCode === null || row.buyerUserId === null) return;
          await notifications.record(
            tx,
            paymentUnapplied(
              { orderCode: row.orderCode, buyerUserId: row.buyerUserId },
              {
                amountPaise: Number(row.amountPaise),
                gatewayPaymentId: row.gatewayPaymentId,
                reason: row.reason,
              },
            ),
          );
        }),
    );
    if (!held) return false;
    if ('unknownOrder' in held) {
      this.logger?.error(
        { amountPaise: payment.amountPaise, gatewayOrderId, gatewayPaymentId: payment.paymentId },
        'payment for a Cashfree order that names no order of ours: not held; check it in the Cashfree dashboard',
      );
      return false;
    }
    // Once, when first held: the admin page is the record now, not this line.
    if (held.isNew) {
      this.logger?.error(
        {
          amountPaise: payment.amountPaise,
          gatewayOrderId,
          gatewayPaymentId: payment.paymentId,
          orderCode: held.orderCode,
          reason: held.reason,
          unappliedPaymentId: held.id,
        },
        'payment could not be applied to its order: refund it from Payments to refund',
      );
    }
    return true;
  }

  async list(): Promise<UnappliedPayment[]> {
    return (await this.repository.listActive(LIST_LIMIT)).map(toUnappliedPayment);
  }

  /**
   * Gives the whole amount back, through the Cashfree order it was paid on.
   * A refusal leaves it open with Cashfree's words; a timeout or 409 leaves it
   * refunding, for the webhook or the reconciler to settle.
   */
  async refund(id: string, adminUserId: string): Promise<UnappliedPayment> {
    const config = readCashfreeConfig();
    if (!config) {
      throw new ConflictError('PAYMENT_NOT_CONFIGURED', 'Online payment is not switched on yet.');
    }

    const started = await this.repository.startRefund(id, adminUserId);
    if (!started.ok) {
      if (started.refusal === 'NOT_FOUND')
        throw new NotFoundError('UNAPPLIED_PAYMENT_NOT_FOUND', 'No such payment');
      throw new ConflictError(
        'NOT_REFUNDABLE',
        'This payment is already being refunded, has been refunded, or was resolved.',
      );
    }
    const { held } = started;
    const refundId = held.refundId;
    if (refundId === null) throw new Error(`refund: ${id} started with no refund id`);

    try {
      await this.recordRefundUpdate(
        await createCashfreeRefund(config, {
          amountPaise: Number(held.amountPaise),
          note: REFUND_NOTE,
          orderId: held.gatewayOrderId,
          refundId,
        }),
      );
    } catch (error) {
      // Cashfree said no outright: nothing was refunded, so it goes back to
      // open with the reason. A 409 means it already has this refund; a
      // timeout or 5xx may have made it. Both stay refunding for the reconciler.
      if (
        error instanceof CashfreeError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 409
      ) {
        await this.repository.settleRefund(refundId, {
          cfRefundId: null,
          failureReason: error.message,
          status: 'failed',
        });
      } else if (!(error instanceof CashfreeError)) {
        // A network failure is not an answer: the row stays refunding, and
        // the reconciler asks Cashfree whether it was made.
        this.logger?.error(
          { err: error, refundId, unappliedPaymentId: id },
          'refund of an unapplied payment did not get an answer',
        );
      }
    }

    const latest = await this.repository.findById(id);
    return toUnappliedPayment(latest ?? held);
  }

  /**
   * A refund Cashfree has decided on, from its answer, its webhook or the
   * reconciler. One that went through tells the buyer; the seller never had
   * this order, so is not told. True when this settled one of ours.
   */
  async recordRefundUpdate(update: CashfreeRefund): Promise<boolean> {
    if (update.state === 'pending') return false;
    const notifications = this.notifications;
    const settled = await this.repository.settleRefund(
      update.refundId,
      { cfRefundId: update.cfRefundId, failureReason: update.description, status: update.state },
      notifications &&
        (async (tx, held) => {
          if (held.orderId === null || held.refundId === null) return;
          await notifications.record(
            tx,
            orderRefunded(await orderAudience(tx, held.orderId), {
              amountPaise: Number(held.amountPaise),
              cancelsOrder: false,
              refundId: held.refundId,
              wasDispatched: false,
            }),
          );
        }),
    );
    return settled !== null;
  }

  /** Asks Cashfree about refunds still in flight after a while, each on its own. */
  async reconcileRefunds(
    now = new Date(),
    batch = RECONCILE_BATCH,
  ): Promise<{ checked: number; failures: ReconcileFailure[]; settled: number }> {
    const config = readCashfreeConfig();
    if (!config) return { checked: 0, failures: [], settled: 0 };

    const refunding = await this.repository.listRefunding(
      new Date(now.getTime() - RECONCILE_AFTER_MS),
      batch,
    );
    let settled = 0;
    const failures: ReconcileFailure[] = [];
    for (const { gatewayOrderId, refundId } of refunding) {
      if (refundId === null) continue;
      try {
        const answer = await getCashfreeRefund(config, gatewayOrderId, refundId).catch(
          (error: unknown) => {
            // Cashfree has never heard of it: the request never arrived, so no
            // money moved and it can be tried again.
            if (error instanceof CashfreeError && error.status === 404) {
              return {
                cfRefundId: null,
                description: 'Cashfree has no record of this refund.',
                refundId,
                state: 'failed' as const,
              };
            }
            throw error;
          },
        );
        if (await this.recordRefundUpdate(answer)) {
          settled += 1;
          continue;
        }
      } catch (error) {
        failures.push({ error, id: refundId });
      }
      // Still with the bank, or the lookup failed: asked about last next time,
      // so the ones behind it get their turn.
      await this.repository
        .markChecked(refundId)
        .catch((error: unknown) => failures.push({ error, id: refundId }));
    }
    return { checked: refunding.length, failures, settled };
  }

  /** Closes one handled another way, with a note saying how. */
  async resolve(id: string, body: unknown, adminUserId: string): Promise<UnappliedPayment> {
    const parsed = zResolveUnappliedPaymentRequest.safeParse(body);
    const note = parsed.success ? parsed.data.note.trim() : '';
    if (note.length < 3) {
      throw new BadRequestError(
        'INVALID_RESOLUTION',
        'Say what was done instead, in 3 to 300 characters.',
      );
    }

    const resolved = await this.repository.resolve(id, adminUserId, note);
    if (!resolved.ok) {
      if (resolved.refusal === 'NOT_FOUND')
        throw new NotFoundError('UNAPPLIED_PAYMENT_NOT_FOUND', 'No such payment');
      throw new ConflictError(
        'NOT_OPEN',
        'Only a payment not being refunded, and not already closed, can be resolved.',
      );
    }
    return toUnappliedPayment(resolved.held);
  }
}
