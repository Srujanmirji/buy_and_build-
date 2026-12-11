import type { AccountDeletionBlocker, AccountDeletionCheck } from '@buybuild/contracts/types';

import { BadRequestError, ConflictError, ForbiddenError } from '../../platform/http/app-error.js';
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
  countOpenOrders: (userId: string, sellerId: string | null) => Promise<number>;
  unpaidSellerBalancePaise: (sellerId: string) => Promise<number>;
  unpaidAgentRupees: (userId: string) => Promise<number>;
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
}

type Identity = Pick<IdentityService, 'requireUser' | 'verifyFreshOtp'>;
type Repository = Pick<IdentityRepository, 'eraseAccount' | 'findSellerId'>;

export interface DeleteAccountInput {
  accessToken?: string;
  phone?: string;
  code?: string;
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

  async deleteAccount(sessionToken: string | undefined, input: DeleteAccountInput): Promise<void> {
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
    const verified = await this.identity.verifyFreshOtp(input);
    if (verified !== user.phone) {
      throw new ForbiddenError('OTP_WRONG_NUMBER', 'That code was for a different number from this account’s.');
    }

    await this.erase(user.id);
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

  private async erase(userId: string): Promise<boolean> {
    const erased = await this.repository.eraseAccount(userId, async (tx, account) => {
      const keys: string[] = [];
      for (const erase of this.modules.erasers) keys.push(...((await erase(tx, account)) ?? []));
      return keys;
    });

    // After the commit: a file cannot be un-deleted if the transaction rolls
    // back. A file left behind is logged for someone to remove, never a reason
    // to tell the person their account was not deleted when it was.
    for (const key of erased?.storageKeys ?? []) {
      try {
        await this.modules.removeFile(key);
      } catch (error) {
        this.modules.onFileRemovalFailed(key, error);
      }
    }
    return erased !== null;
  }

  private async blockers(userId: string): Promise<AccountDeletionBlocker[]> {
    const sellerId = await this.repository.findSellerId(userId);
    const [openOrders, sellerOwed, agentOwed] = await Promise.all([
      this.modules.countOpenOrders(userId, sellerId),
      sellerId === null ? 0 : this.modules.unpaidSellerBalancePaise(sellerId),
      this.modules.unpaidAgentRupees(userId),
    ]);

    const blockers: AccountDeletionBlocker[] = [];
    if (openOrders > 0) {
      blockers.push({
        kind: 'open_order',
        message:
          openOrders === 1
            ? 'You have 1 order that is not delivered yet. Wait for it to arrive, or if it’s stuck, contact support and we’ll cancel and refund it.'
            : `You have ${openOrders} orders that are not delivered yet. Wait for them to arrive, or if one is stuck, contact support and we’ll cancel and refund it.`,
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
    return blockers;
  }
}
