import type { NotificationsService } from '../notifications/notifications.service.js';
import { orderDelivered, orderDeliveredToSeller, orderDispatched } from '../notifications/order-messages.js';
import { randomInt } from 'node:crypto';

import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../platform/http/app-error.js';
import type { DeliveryRepository } from './delivery.repository.js';

type Repository = Pick<
  DeliveryRepository,
  'deliver' | 'dispatch' | 'findForDriver' | 'listForDriver'
>;

/**
 * How long the seller's money is held after this delivery.
 *
 * Read at the moment of delivery rather than injected as a number, so a change
 * to the setting takes effect on the next delivery without a restart — and so
 * deliveries already recorded keep the date they were given.
 */
interface HoldPeriod {
  holdDays(): Promise<number>;
}

interface Driver {
  id: string;
  role: string;
}

/**
 * Six digits, from a real random source.
 *
 * `Math.random` is predictable enough that a code could be guessed from
 * another one issued nearby, and this code is the thing that says a customer
 * received their goods.
 */
function newDeliveryCode(): string {
  return String(randomInt(100_000, 1_000_000));
}

/**
 * Getting goods from a seller to a customer, and proving it happened.
 *
 * Nothing recorded delivery before this. `orders.status` carried `dispatched`,
 * `delivered` and `cancelled` and nothing ever wrote them, so an order could be
 * paid for and never move again — and no seller could be paid, because the hold
 * cannot start until the goods arrive.
 */
export class DeliveryService {
  constructor(
    private readonly repository: Repository,
    private readonly payouts: HoldPeriod,
    /** Optional so existing tests construct the service unchanged. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
  ) {}

  /**
   * Being signed in is not being a driver.
   *
   * `driver` deliberately, not `agent`: that word already means a referral
   * agent, and reusing it would make every later sentence about agents
   * ambiguous — including the ones about paying them.
   */
  private requireDriver(user: Driver) {
    if (user.role !== 'driver' && user.role !== 'admin') {
      throw new ForbiddenError('NOT_A_DRIVER', 'This is for delivery staff.');
    }
  }

  /** Work to pick up, plus whatever this driver is already carrying. */
  async myWork(user: Driver) {
    this.requireDriver(user);

    return this.repository.listForDriver(user.id);
  }

  /**
   * Takes a job and marks the goods collected.
   *
   * The delivery code is generated here rather than at payment, so it does not
   * sit around being guessable for days before it means anything.
   */
  async dispatch(user: Driver, orderCode: string) {
    this.requireDriver(user);

    const notifications = this.notifications;
    const taken = await this.repository.dispatch(
      orderCode,
      user.id,
      newDeliveryCode(),
      notifications &&
        (async (tx, audience) => {
          await notifications.record(tx, orderDispatched(audience));
        }),
    );
    if (taken !== null) return taken;

    // The update matched nothing, so say which of the reasons it was rather
    // than a bare failure — a driver standing at a gate needs to know whether
    // to wait, ring the office, or move on.
    const order = await this.repository.findForDriver(orderCode);
    if (order === null) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order.');
    if (order.paymentStatus !== 'paid') {
      throw new ConflictError('ORDER_NOT_PAID', 'That order has not been paid for yet.');
    }
    if (order.driverId !== null && order.driverId !== user.id) {
      throw new ConflictError('ALREADY_TAKEN', 'Another driver has already taken that one.');
    }
    throw new ConflictError('ALREADY_DISPATCHED', 'That order has already left the seller.');
  }

  /**
   * Records the handover, and how it was proven.
   *
   * The customer reads a code off their order and gives it to the driver. When
   * they are not there, the client's instruction is to deliver per their
   * instructions and let the photograph stand as proof — so delivery is still
   * recorded, and an absent customer never leaves a seller unpaid.
   *
   * Which of the two happened is stored, because they are not equally strong:
   * a damage claim against a photograph-only delivery rests entirely on one
   * picture taken by our own driver.
   */
  async deliver(user: Driver, orderCode: string, input: unknown) {
    this.requireDriver(user);

    const body = (input ?? {}) as Record<string, unknown>;
    const given = typeof body.deliveryCode === 'string' ? body.deliveryCode.trim() : '';
    const withoutCode = body.customerAbsent === true;

    if (given === '' && !withoutCode) {
      throw new BadRequestError(
        'DELIVERY_CODE_REQUIRED',
        'Enter the code the customer gives you, or say they were not there.',
      );
    }

    const order = await this.repository.findForDriver(orderCode);
    if (order === null) throw new NotFoundError('ORDER_NOT_FOUND', 'No such order.');
    if (order.status !== 'dispatched') {
      throw new ConflictError(
        'NOT_DISPATCHED',
        order.status === 'delivered'
          ? 'That order is already delivered.'
          : 'Collect the goods from the seller first.',
      );
    }

    if (!withoutCode && given !== order.deliveryCode) {
      throw new BadRequestError('DELIVERY_CODE_WRONG', 'That code does not match this order.');
    }

    // The hold period is read once and used twice: to stamp the seller's
    // release date, and to tell the buyer how long they have to report a
    // problem. The same number, so the two can never disagree.
    const holdDays = await this.payouts.holdDays();
    const notifications = this.notifications;
    const delivered = await this.repository.deliver(
      orderCode,
      user.id,
      withoutCode ? 'photo' : 'otp',
      holdDays,
      notifications &&
        (async (tx, audience, { payoutReleaseAt }) => {
          await notifications.record(tx, orderDelivered(audience, holdDays));
          const seller = orderDeliveredToSeller(audience, payoutReleaseAt);
          if (seller) await notifications.record(tx, seller);
        }),
    );

    // Scoped to this driver, so a matching code from somebody else's phone
    // still cannot close the job.
    if (delivered === null) {
      throw new ConflictError('NOT_YOURS', 'That order is not assigned to you.');
    }

    return delivered;
  }
}
