import type { AccountDeletionBlocker, AccountDeletionCheck } from '@buybuild/contracts/types';

import { BadRequestError, ConflictError } from '../../platform/http/app-error.js';
import type { Executor } from '../notifications/notifications.repository.js';
import type { IdentityRepository } from './identity.repository.js';
import type { IdentityService } from './identity.service.js';

/** The account being erased, as the other modules need it. */
export interface ErasedAccount {
  id: string;
  /** The real number, read before identity replaces it. */
  phone: string;
}

/**
 * What the other modules contribute, injected by the composition root so
 * identity never imports their tables. Each one touches only its own schema.
 */
export interface AccountDeletionModules {
  /** On `db` when given: the deletion's own transaction, for its last look. */
  countOpenOrders: (userId: string, sellerId: string | null, db?: Executor) => Promise<number>;
  unpaidSellerBalancePaise: (sellerId: string) => Promise<number>;
  unpaidAgentRupees: (userId: string) => Promise<number>;
  /** A paid membership still charging: cancel it first, or Cashfree keeps charging a deleted account. */
  hasLiveMembership?: (userId: string) => Promise<boolean>;
  /**
   * Run in identity's transaction, before identity anonymises the user. An
   * eraser may return the storage keys of files whose rows it deleted; they
   * are removed with identity's own once the transaction has committed.
   */
  erasers: ((tx: Executor, account: ErasedAccount) => Promise<string[] | void>)[];
  /** Removes an erased account's files once the transaction has committed. */
  removeFile: (storageKey: string) => Promise<void>;
  /** Told about a file that could not be removed; the account is still deleted. */
  onFileRemovalFailed: (storageKey: string, error: unknown) => void;
  /**
   * Notes the erasure outside the database once it has committed, for a restore.
   * Handles its own failures: the account is deleted whatever happens to the note.
   */
  recordErased?: (userId: string) => Promise<void>;
  /** Runs once the erasure has committed, e.g. to drop cached copies of what was taken down. */
  afterErase?: (userId: string) => Promise<void>;
}

/** A builder can have hundreds of photos; one at a time would outlast the request. */
const FILES_AT_ONCE = 10;
/**
 * No new batch starts after this long: the website's proxy gives up at 30
 * seconds, and the person would be told that a finished deletion had failed. The
 * files left were queued with the erasure, and the hourly sweep deletes them.
 */
const FILES_TIME_MS = 5_000;

type Identity = Pick<IdentityService, 'requireUser' | 'verifyFreshOtp'>;
type Repository = Pick<IdentityRepository, 'eraseAccount' | 'findSellerId'>;

export interface DeleteAccountInput {
  accessToken?: string;
  phone?: string;
  code?: string;
}

/**
 * Why open orders block. The count covers orders they sold as well as bought,
 * so it speaks to both; a seller with steady orders has to stop new ones, as a
 * seller cannot cancel a buyer's unpaid order.
 */
function openOrdersMessage(count: number): string {
  return count === 1
    ? 'You have 1 order that is still open. If it’s unpaid, the buyer can cancel it from their orders, or it’s cancelled automatically after 3 days. If it’s paid, wait for it to arrive, or contact support and we’ll cancel and refund it. If you sell, stop taking new orders first (mark your offers out of stock), so unpaid ones can clear.'
    : `You have ${count} orders that are still open. Unpaid ones can be cancelled by the buyer from their orders, or are cancelled automatically after 3 days. Paid ones must arrive first, or contact support and we’ll cancel and refund them. If you sell, stop taking new orders first (mark your offers out of stock), so unpaid ones can clear.`;
}

function rupees(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

/**
 * Deleting an account: App Store 5.1.1(v) and Google Play both require it.
 *
 * Immediate after a fresh OTP, with no grace period. Personal details are
 * erased, what the person posted is taken down, and money and tax records are
 * kept with the person anonymised. Refused while an order is on its way or
 * money is still owed to them, because there would be nobody left to settle it
 * with.
 */
export class AccountDeletionService {
  constructor(
    private readonly identity: Identity,
    private readonly repository: Repository,
    private readonly modules: AccountDeletionModules,
  ) {}

  async check(sessionToken: string | undefined): Promise<AccountDeletionCheck> {
    const user = await this.identity.requireUser(sessionToken);
    const blockers = await this.blockers(user.id);
    return { canDelete: blockers.length === 0, blockers };
  }

  async deleteAccount(
    sessionToken: string | undefined,
    input: DeleteAccountInput,
    /** Whose wrong codes these are: their network address. */
    visitor?: string,
  ): Promise<void> {
    const user = await this.identity.requireUser(sessionToken);

    const hasCode = Boolean(input.phone && input.code);
    if (!input.accessToken && !hasCode) {
      throw new BadRequestError('OTP_REQUIRED', 'Confirm with the code we texted to your number.');
    }

    // Checked before the code is spent, so a refusal costs no second OTP.
    const blockers = await this.blockers(user.id);
    if (blockers.length > 0) {
      throw new ConflictError('ACCOUNT_DELETION_BLOCKED', blockers.map((b) => b.message).join(' '));
    }

    // The code must prove this account's own number. A session alone is not
    // enough: a borrowed, unlocked phone must not be able to delete an account.
    await this.identity.verifyFreshOtp(input, {
      ownPhone: user.phone,
      visitor,
      allowReviewerCode: true,
    });

    await this.erase(user.id, true);
  }

  /**
   * Erases an account again after a database restore brought it back. The
   * person already proved their number and passed the checks when they asked;
   * the restore undid that, so neither is asked again. No route reaches this:
   * only scripts/re-erase-accounts.ts, run from the restore runbook.
   */
  async eraseRestored(userId: string): Promise<boolean> {
    return this.erase(userId);
  }

  /**
   * With `recheckOrders`, open orders are counted again under the account's
   * lock: one placed after the first check would otherwise lose its buyer's
   * phone and still be paid for and delivered. Placing an order share-locks
   * the same row (orders.repository.ts), so none can slip in after this look.
   * A re-erase after a restore skips it: that deletion was already granted.
   */
  private async erase(userId: string, recheckOrders = false): Promise<boolean> {
    const erased = await this.repository.eraseAccount(userId, async (tx, account) => {
      if (recheckOrders) {
        const sellerId = await this.repository.findSellerId(userId, tx);
        const open = await this.modules.countOpenOrders(userId, sellerId, tx);
        if (open > 0) {
          throw new ConflictError('ACCOUNT_DELETION_BLOCKED', openOrdersMessage(open));
        }
      }
      const keys: string[] = [];
      for (const erase of this.modules.erasers) keys.push(...((await erase(tx, account)) ?? []));
      return keys;
    });

    if (erased === null) return false;

    // After the commit: a file cannot be un-deleted if the transaction rolls
    // back. The note starts first, because a restart would lose it; the files go
    // meanwhile, so that a storage service that hangs is waited for once.
    await Promise.all([this.modules.recordErased?.(userId), this.removeFiles(erased.storageKeys)]);
    await this.modules.afterErase?.(userId);
    return true;
  }

  /**
   * A file left behind is logged for someone to remove, never a reason to tell
   * the person their account was not deleted when it was.
   */
  private async removeFiles(keys: string[]): Promise<void> {
    const startedAt = Date.now();
    for (let start = 0; start < keys.length; start += FILES_AT_ONCE) {
      if (Date.now() - startedAt > FILES_TIME_MS) return;
      await Promise.all(
        keys.slice(start, start + FILES_AT_ONCE).map(async (key) => {
          try {
            await this.modules.removeFile(key);
          } catch (error) {
            this.modules.onFileRemovalFailed(key, error);
          }
        }),
      );
    }
  }

  private async blockers(userId: string): Promise<AccountDeletionBlocker[]> {
    const sellerId = await this.repository.findSellerId(userId);
    const [openOrders, sellerOwed, agentOwed, hasMembership] = await Promise.all([
      this.modules.countOpenOrders(userId, sellerId),
      sellerId === null ? 0 : this.modules.unpaidSellerBalancePaise(sellerId),
      this.modules.unpaidAgentRupees(userId),
      this.modules.hasLiveMembership?.(userId) ?? false,
    ]);

    const blockers: AccountDeletionBlocker[] = [];
    if (openOrders > 0) {
      blockers.push({
        kind: 'open_order',
        message: openOrdersMessage(openOrders),
      });
    }
    if (sellerOwed > 0) {
      blockers.push({
        kind: 'seller_balance',
        message: `${rupees(sellerOwed / 100)} from your sales has not been paid out to you yet. Once it is, you can delete your account.`,
      });
    }
    if (agentOwed > 0) {
      blockers.push({
        kind: 'agent_balance',
        message: `${rupees(agentOwed)} in referral rewards is still yours. Withdraw it, or contact support, before you delete your account.`,
      });
    }
    if (hasMembership) {
      blockers.push({
        kind: 'membership',
        message:
          'Your paid membership is still active. Cancel it from the membership page first, so you are not charged after your account is gone.',
      });
    }
    return blockers;
  }
}
