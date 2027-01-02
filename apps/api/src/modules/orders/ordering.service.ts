import type { AdminOrdering, Ordering } from '@buybuild/contracts/types';

import {
  BadRequestError,
  ConflictError,
  ServiceUnavailableError,
} from '../../platform/http/app-error.js';
import { readCashfreeConfig } from '../payments/cashfree.js';
import type { OrderingRepository, OrderingSettingsRow } from './ordering.repository.js';

/** What the last read of the setting said. Closed until a read says otherwise. */
let lastRead = false;

/**
 * Local development and tests open ordering with MATERIALS_ORDERING=true. The
 * live server ignores it, so the admin panel is the only switch there.
 */
function isOpenForDevelopment(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.MATERIALS_ORDERING?.trim() === 'true';
}

/**
 * Whether buyers can order materials, for what the catalogue shows: whether a
 * seller needs a commission rate, and whether our own stock is listed.
 *
 * It answers from the last read, at most `ORDERING_REFRESH_MS` old, so building
 * a query never waits for another one. Taking an order asks
 * `OrderingService.isOpen` instead, which reads the setting itself.
 */
export function isOrderingOpen(): boolean {
  return isOpenForDevelopment() || lastRead;
}

/** How often each running server reads the setting again, for a change made on another one. */
export const ORDERING_REFRESH_MS = 30_000;

/** What a buyer hears when they order or pay while ordering is closed. */
export const orderingClosed = (hint = '') =>
  new ServiceUnavailableError('ORDERING_CLOSED', `Online ordering is closed at the moment.${hint}`);

export class OrderingService {
  constructor(private readonly repository: Pick<OrderingRepository, 'getSettings' | 'save'>) {}

  /** Read from the database every time: this is what stands between a buyer and a charge. */
  async isOpen(): Promise<boolean> {
    this.remember(await this.repository.getSettings());
    return isOrderingOpen();
  }

  async getPublic(): Promise<Ordering> {
    return { isOpen: await this.isOpen() };
  }

  async getForAdmin(): Promise<AdminOrdering> {
    return this.toAdmin(await this.repository.getSettings());
  }

  /**
   * Opens or closes ordering for every buyer.
   *
   * Opening needs online payment: an order is only sent out once it is paid,
   * so without Cashfree every order would be placed and then stuck.
   */
  async save(input: unknown, adminUserId: string): Promise<AdminOrdering> {
    const isOpen = (input as { isOpen?: unknown } | null)?.isOpen;
    if (typeof isOpen !== 'boolean') {
      throw new BadRequestError('INVALID_ORDERING', 'Ordering must be switched on or off.');
    }
    if (isOpen && readCashfreeConfig() === null) {
      throw new ConflictError(
        'PAYMENTS_NOT_READY',
        'Online payment is not set up on the server yet, so no order could be paid or sent out.',
      );
    }

    return this.toAdmin(await this.repository.save({ isOpen, updatedBy: adminUserId }));
  }

  private toAdmin(row: OrderingSettingsRow): AdminOrdering {
    this.remember(row);
    return {
      isOpen: isOrderingOpen(),
      isPaymentReady: readCashfreeConfig() !== null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private remember(row: OrderingSettingsRow): void {
    lastRead = row.isOpen;
  }
}
