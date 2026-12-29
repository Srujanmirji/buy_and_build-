import type { OtpRequestResult } from '@buybuild/contracts/types';

import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../platform/http/app-error.js';
import type { Executor } from '../notifications/notifications.repository.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { phoneInUse, type IdentityRepository, type LockedAccount } from './identity.repository.js';
import {
  hashSessionToken,
  indianMobileOrRefuse,
  type IdentityService,
} from './identity.service.js';
import { effectiveStaffRoles } from './staff-roles.js';

/** Successful changes one account may make in the window. */
const MAX_CHANGES = 3;
const CHANGE_WINDOW_DAYS = 30;
/** How long a code from the current number lets the change go on: time to read a second text. */
const CONFIRMED_MS = 15 * 60_000;

type Identity = Pick<
  IdentityService,
  | 'getProfile'
  | 'headAdminPhones'
  | 'isProtectedHeadAdminPhone'
  | 'isReviewerPhone'
  | 'requestOtp'
  | 'requireNotBlocked'
  | 'requireUser'
  | 'sendOtp'
  | 'verifyFreshOtp'
>;
type Repository = Pick<
  IdentityRepository,
  | 'changePhone'
  | 'clearOtpAttempts'
  | 'confirmSessionPhone'
  | 'countPhoneChanges'
  | 'isSessionPhoneConfirmed'
  | 'recordPhoneChange'
  | 'spendSessionPhoneConfirmation'
>;

/**
 * A module's part of a number change, run inside its transaction: moves the
 * copies it took from the account's number, so deleting the account still finds
 * them and nobody is handed the old one.
 */
export type PhoneFollower = (tx: Executor, from: string, to: string) => Promise<unknown>;

const confirmedSince = () => new Date(Date.now() - CONFIRMED_MS);

function notConfirmed(): ForbiddenError {
  return new ForbiddenError(
    'PHONE_NOT_CONFIRMED',
    'First enter the code we text to the number you have now. If you no longer have it, contact support.',
  );
}

/**
 * Moving an account to a new sign-in number: a code from the number it has now,
 * then one from the new number.
 *
 * A session alone is not enough, as for deleting an account: whoever holds a
 * stolen one could otherwise keep the account, and shut its owner out, for good.
 *
 * Only an ordinary customer may: a staff, delivery or reviewer number decides
 * what the account can do, so those are changed by the team.
 */
export class PhoneChangeService {
  constructor(
    private readonly identity: Identity,
    private readonly repository: Repository,
    private readonly notifications: Pick<NotificationsService, 'record'>,
    private readonly followers: readonly PhoneFollower[],
  ) {}

  /**
   * Checks the code texted to the account's own number, by the ordinary
   * sign-in request. This session may then change the number for 15 minutes.
   */
  async confirmCurrent(sessionToken: string | undefined, code: string, visitor: string): Promise<void> {
    const user = await this.identity.requireUser(sessionToken);
    this.identity.requireNotBlocked(user);
    this.ordinaryOrRefuse(user);
    await this.identity.verifyFreshOtp({ phone: user.phone, code }, { ownPhone: user.phone, visitor });
    await this.repository.confirmSessionPhone(hashSessionToken(sessionToken!));
    await this.repository.clearOtpAttempts(user.phone);
  }

  /** Never looks the number up, so it cannot be used to ask who has an account. */
  async requestCode(
    sessionToken: string | undefined,
    newPhone: string,
    visitor: string,
  ): Promise<OtpRequestResult> {
    const { phone } = await this.allowed(sessionToken, newPhone);
    // The reviewers' number is never texted from here: counted and answered
    // like any other, and its fixed code is not accepted below.
    return this.identity.isReviewerPhone(phone)
      ? this.identity.requestOtp(phone, visitor)
      : this.identity.sendOtp(phone, visitor);
  }

  async change(
    sessionToken: string | undefined,
    input: { phone: string; code: string },
    visitor: string,
  ) {
    const { user, phone } = await this.allowed(sessionToken, input.phone);
    // The sign-in checker: its lock, its counts, and never the reviewers' fixed code.
    await this.identity.verifyFreshOtp({ phone, code: input.code }, { ownPhone: phone, visitor });
    // A listed head admin number is a head admin from the moment an account holds it.
    if (this.identity.isProtectedHeadAdminPhone(phone) || this.identity.isReviewerPhone(phone)) {
      throw phoneInUse();
    }

    await this.repository.changePhone(
      user.id,
      // `allowed` has proved there is a session, so there is a token.
      { phone, keepTokenHash: hashSessionToken(sessionToken!) },
      async (tx, account) => {
        if (account.disabledAt)
          throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
        this.identity.requireNotBlocked(account);
        if (account.phone !== user.phone) {
          throw new ConflictError(
            'PHONE_CHANGE_CONFLICT',
            'Your number was changed a moment ago. Refresh and try again.',
          );
        }
        this.ordinaryOrRefuse(account);
        const isConfirmed = await this.repository.spendSessionPhoneConfirmation(
          tx,
          hashSessionToken(sessionToken!),
          confirmedSince(),
        );
        if (!isConfirmed) throw notConfirmed();
        if (
          (await this.repository.countPhoneChanges(tx, user.id, CHANGE_WINDOW_DAYS)) >= MAX_CHANGES
        ) {
          throw new TooManyRequestsError(
            'PHONE_CHANGE_LIMIT',
            `You can change your number ${MAX_CHANGES} times in ${CHANGE_WINDOW_DAYS} days. Contact support if you need to sooner.`,
            // The whole window: the most there is to wait.
            CHANGE_WINDOW_DAYS * 24 * 60 * 60,
          );
        }
        await this.repository.recordPhoneChange(tx, user.id);
        for (const follow of this.followers) await follow(tx, user.phone, phone);
        await this.notifications.record(tx, {
          userId: user.id,
          kind: 'phone_changed',
          title: 'Your phone number was changed',
          body: 'If this was not you, contact support.',
          link: '/support',
        });
      },
    );

    await this.repository.clearOtpAttempts(phone);
    return this.identity.getProfile(sessionToken);
  }

  /** Everything that can be refused before a code is sent or checked. */
  private async allowed(sessionToken: string | undefined, newPhone: string) {
    const user = await this.identity.requireUser(sessionToken);
    const phone = indianMobileOrRefuse(newPhone);
    if (phone === user.phone) {
      throw new BadRequestError('PHONE_UNCHANGED', 'That is already your number.');
    }
    this.identity.requireNotBlocked(user);
    this.ordinaryOrRefuse(user);
    const isConfirmed = await this.repository.isSessionPhoneConfirmed(
      hashSessionToken(sessionToken!),
      confirmedSince(),
    );
    if (!isConfirmed) throw notConfirmed();
    return { user, phone };
  }

  private ordinaryOrRefuse(
    account: Pick<LockedAccount, 'phone' | 'role' | 'staffRoles'> & { isStaffSessionOver?: boolean },
  ): void {
    if (
      account.role !== 'buyer' ||
      // Its roles are left out of an old session, but it is still a staff account.
      account.isStaffSessionOver ||
      effectiveStaffRoles(account, this.identity.headAdminPhones).length > 0 ||
      this.identity.isReviewerPhone(account.phone)
    ) {
      throw new ForbiddenError(
        'PHONE_CHANGE_NOT_ALLOWED',
        'This account’s number can only be changed by our team.',
      );
    }
  }
}
