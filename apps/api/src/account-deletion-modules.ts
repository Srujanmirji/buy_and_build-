import type { AccountDeletionModules } from './modules/identity/account-deletion.service.js';
import type { PhoneFollower } from './modules/identity/phone-change.service.js';
import { hasLiveMembership } from './modules/billing/account-erasure.js';
import { eraseBlocksAccount } from './modules/blocks/account-erasure.js';
import { eraseCatalogueAccount } from './modules/catalogue/account-erasure.js';
import { eraseEstateAccount, forgetErasedListings } from './modules/estate/account-erasure.js';
import { eraseNotificationsAccount } from './modules/notifications/account-erasure.js';
import type { Executor } from './modules/notifications/notifications.repository.js';
import { countOpenOrders, eraseOrdersAccount } from './modules/orders/account-erasure.js';
import { unpaidSellerBalancePaise } from './modules/payouts/account-erasure.js';
import { eraseReferralAccount, unpaidAgentRupees } from './modules/referral/account-erasure.js';
import { eraseRevealsAccount, moveRevealedPhone } from './modules/reveals/account-erasure.js';
import { eraseSellerAccount } from './modules/seller/account-erasure.js';
import { eraseSupportAccount } from './modules/support/account-erasure.js';
import { eraseTradesAccount, moveProviderEnquiry, type ErasureNotifier } from './modules/trades/account-erasure.js';
import type { StorageService } from './platform/storage/storage.service.js';

/**
 * What each module contributes to deleting an account, in one place so the API
 * and the post-restore script (scripts/re-erase-accounts.ts) erase the same
 * things. Each eraser touches only its own module's schema.
 *
 * `notifier` tells the other side when deleted work is closed. The
 * post-restore script passes one that sends nothing, so a restore never
 * notifies anyone twice.
 *
 * `forgetListing` drops a listing's cached public reads; the erased account's
 * listings are archived, so their cached pages must not outlive the commit.
 */
export function accountDeletionModules(
  database: Executor,
  files: Pick<AccountDeletionModules, 'removeFile' | 'onFileRemovalFailed' | 'recordErased'>,
  notifier: ErasureNotifier,
  forgetListing?: (listingCode: string) => Promise<void>,
): AccountDeletionModules {
  return {
    countOpenOrders: (userId, sellerId, db = database) => countOpenOrders(db, userId, sellerId),
    unpaidSellerBalancePaise: (sellerId) => unpaidSellerBalancePaise(database, sellerId),
    unpaidAgentRupees: (userId) => unpaidAgentRupees(database, userId),
    hasLiveMembership: (userId) => hasLiveMembership(database, userId),
    erasers: [
      (tx, account) => eraseRevealsAccount(tx, account.id, account.phone),
      (tx, account) => eraseEstateAccount(tx, account.id, account.phone),
      (tx, account) => eraseTradesAccount(tx, account.id, account.phone, notifier),
      (tx, account) => eraseCatalogueAccount(tx, account.id),
      (tx, account) => eraseOrdersAccount(tx, account.id),
      (tx, account) => eraseNotificationsAccount(tx, account.id),
      (tx, account) => eraseBlocksAccount(tx, account.id),
      (tx, account) => eraseSupportAccount(tx, account.id),
      (tx, account) => eraseSellerAccount(tx, account.id),
      (tx, account) => eraseReferralAccount(tx, account.id),
    ],
    ...files,
    afterErase: forgetListing && ((userId) => forgetErasedListings(database, userId, forgetListing)),
  };
}

/**
 * The copies of an account's number that the erasers above find by number: each
 * must move when the number changes, or deleting the account would leave it.
 */
export const phoneChangeFollowers: readonly PhoneFollower[] = [moveRevealedPhone, moveProviderEnquiry];

/**
 * Notes an erasure outside the database. The id is logged first: a process
 * stopped during the write says nothing more, and a restore needs every id
 * (docs/engineering/runbooks/restore.md quotes both messages).
 */
export function erasureRecorder(
  storage: Pick<StorageService, 'recordErasedAccount'>,
  logger: Record<'info' | 'error', (fields: object, message: string) => void>,
): (userId: string) => Promise<void> {
  return async (userId) => {
    logger.info({ userId }, 'account deletion: erased');
    try {
      await storage.recordErasedAccount(userId);
    } catch (error) {
      logger.error(
        { err: error, userId },
        'account deletion: not recorded for restores; add it by hand (runbooks/restore.md)',
      );
    }
  };
}
