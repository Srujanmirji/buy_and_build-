import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import type { OtpRequestResult, SessionResponse, StaffRole } from '@buybuild/contracts/types';

import {
  BadRequestError,
  UpstreamServiceError,
  ConflictError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../platform/http/app-error.js';
import { assertCleanText } from '../../platform/content/word-filter.js';
import type {
  IdentityRepository,
  OnboardingInput,
  ProfilePatch,
} from './identity.repository.js';
import type { OtpPaidTextLimits, OtpRequestLimits, OtpTextTotals } from './otp-rows.js';
import type { ReviewerLogin } from './reviewer-login.js';
import { effectiveStaffRoles, hasAnyStaffRole } from './staff-roles.js';

const PERSISTENT_SESSION_MS = 30 * 24 * 60 * 60 * 1_000;
const BROWSER_SESSION_MS = 24 * 60 * 60 * 1_000;
/** A session this old keeps its sign-in but no longer carries staff rights. */
const STAFF_SESSION_MS = 12 * 60 * 60 * 1_000;
/** How lately staff must have signed in to move money or change roles. */
const STAFF_RECENT_SIGN_IN_MS = 30 * 60 * 1_000;

type Repository = Pick<
  IdentityRepository,
  | 'completeOnboarding'
  | 'createSession'
  | 'findVerification'
  | 'findOrCreateVerifiedUser'
  | 'clearOtpAttempts'
  | 'findOtpLock'
  | 'findProfile'
  | 'findRolesByPhone'
  | 'hasRecentText'
  | 'recordOtpRequest'
  | 'recordWrongCode'
  | 'revokeOtherSessions'
  | 'revokeSession'
  | 'findUserBySessionToken'
  | 'updateProfile'
>;

interface VerifySessionInput {
  /** An MSG91 widget token, from a page loaded before the website sent codes through us. */
  accessToken?: string;
  /** The website's and the app's path: the number, and the code texted to it. */
  phone?: string;
  code?: string;
  ipAddress?: string;
  /** Whose wrong codes these are: their network address. */
  visitor?: string;
  rememberMe: boolean;
  userAgent?: string;
}

export interface VerifiedSession {
  expiresAt: Date;
  response: SessionResponse;
  sessionToken: string;
}

/** Sessions are stored as a SHA-256 of the token, never the token itself. */
export function hashSessionToken(sessionToken: string): Buffer {
  return createHash('sha256').update(sessionToken).digest();
}

/** The only fields a profile update may touch. */
const EDITABLE_PROFILE_FIELDS = [
  'buyerRole',
  'city',
  'deliverySpeed',
  'email',
  'fullName',
  'gstin',
  'interestedCategories',
  'pincode',
  'whatsappNotifications',
] as const satisfies readonly (keyof ProfilePatch)[];

function pickProfileFields(patch: ProfilePatch): ProfilePatch {
  const safe: Record<string, unknown> = {};
  for (const field of EDITABLE_PROFILE_FIELDS) {
    if (patch[field] !== undefined) safe[field] = patch[field];
  }
  return safe as ProfilePatch;
}

/**
 * One number, one key.
 *
 * "9845012345", "+91 98450 12345" and "+919845012345" are the same person, and
 * a limit that treated them as three would not be a limit. Everything is folded
 * to E.164 before it is counted.
 */
export function normalisePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

/**
 * What one visitor may ask of one number in an hour, and in a day.
 *
 * Anyone can ask for codes to a number that is not theirs, so these are below
 * the limits on the number itself: a stranger who uses up their own allowance
 * leaves the owner some.
 */
export const OTP_MAX_REQUESTS = 3;
export const OTP_MAX_REQUESTS_PER_DAY = 6;
export const OTP_WINDOW_MINUTES = 60;
export const OTP_LOCK_MINUTES = 60;
/** Texts to one number in an hour, and in a day, whoever asks. Each is paid for. */
export const OTP_MAX_TEXTS = 6;
export const OTP_MAX_TEXTS_PER_DAY = 10;
/** Wrong codes from one visitor before they are locked out of the number. */
export const OTP_MAX_WRONG_CODES = 5;
/** Wrong codes from everyone before the number locks: many addresses cannot guess a code. */
export const OTP_MAX_WRONG_CODES_PER_NUMBER = 20;
/**
 * How long after a text a code is worth checking. MSG91 is told to expire it in
 * five minutes, so with no text in this time there is nothing to guess.
 */
export const OTP_CODE_CHECK_MINUTES = 10;
/**
 * Texts to every number together, in an hour and in a day: the most a stranger
 * can make us pay for. Raise with OTP_TEXTS_PER_HOUR and OTP_TEXTS_PER_DAY.
 */
export const OTP_TOTAL_TEXTS_PER_HOUR = 200;
export const OTP_TOTAL_TEXTS_PER_DAY = 1000;
/**
 * Texts one network address may cause, to any numbers together. Well below the
 * total, so one address cannot use it up and leave nobody a code; high enough
 * for the many people behind one mobile carrier's address.
 */
export const OTP_ADDRESS_TEXTS_PER_HOUR = 30;
export const OTP_ADDRESS_TEXTS_PER_DAY = 100;

export function otpTextCapFromEnv(env: NodeJS.ProcessEnv): OtpTextTotals {
  const read = (name: string, fallback: number) => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new Error(`${name} must be a whole number above 0`);
    }
    return value;
  };
  return {
    perHour: read('OTP_TEXTS_PER_HOUR', OTP_TOTAL_TEXTS_PER_HOUR),
    perDay: read('OTP_TEXTS_PER_DAY', OTP_TOTAL_TEXTS_PER_DAY),
  };
}

const INDIAN_MOBILE = /^\+91[6-9][0-9]{9}$/;

/**
 * Normalises a number and refuses anything that is not an Indian mobile.
 *
 * The service is India-only, and every code we text is paid for: a foreign
 * number is an SMS bill nobody here asked for.
 */
export function indianMobileOrRefuse(raw: string): string {
  const phone = normalisePhone(raw);
  if (!INDIAN_MOBILE.test(phone)) {
    throw new BadRequestError('PHONE_NOT_SUPPORTED', 'Enter a 10-digit Indian mobile number.');
  }
  return phone;
}

function lockedError(lockedUntil: Date): TooManyRequestsError {
  const msLeft = lockedUntil.getTime() - Date.now();
  const minutes = Math.ceil(msLeft / 60_000);
  return new TooManyRequestsError(
    'OTP_LOCKED',
    `Too many sign-in attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    Math.max(1, Math.ceil(msLeft / 1000)),
  );
}

export class IdentityService {
  constructor(
    private readonly repository: Repository,
    private readonly verifyAccessToken: (accessToken: string) => Promise<string>,
    /**
     * Server-sent codes, which the website and the app sign in with.
     *
     * Optional so tests that need no codes construct the service without one,
     * and absent means sending is not configured rather than silently broken.
     */
    private readonly otpSender?: {
      send: (phone: string) => Promise<void>;
      verify: (phone: string, code: string) => Promise<string>;
    },
    /** The app store reviewers' number and fixed code. Absent means the feature is off. */
    private readonly reviewer?: ReviewerLogin,
    /**
     * E.164 phone numbers that are `head_admin` and protected while they are
     * listed. Never written to `staff_roles`, so unlisting a number revokes it.
     */
    readonly headAdminPhones: readonly string[] = [],
    private readonly texts: Partial<OtpTextTotals> & {
      logger?: { error: (context: object, message: string) => void };
    } = {},
  ) {}

  isProtectedHeadAdminPhone(phone: string): boolean {
    return this.headAdminPhones.includes(phone);
  }

  isReviewerPhone(phone: string): boolean {
    return this.reviewer?.phone === normalisePhone(phone);
  }

  /**
   * For the reviewers' number, a stand-in for MSG91 that texts nothing and
   * accepts the one fixed code. Everything around it — the request count, the
   * lock, the wrong-code count — is the ordinary path.
   *
   * Null for every other number, and for this one while its account is anything
   * but an ordinary buyer's with no staff roles: a fixed code must never open a
   * staff account.
   * Posting a listing or selling does not change the role.
   */
  private async reviewerSenderFor(phone: string) {
    const reviewer = this.reviewer;
    if (!reviewer || normalisePhone(phone) !== reviewer.phone) return null;
    const account = (await this.repository.findRolesByPhone(reviewer.phone)) ?? {
      role: 'buyer' as const,
    };
    if (account.role !== 'buyer') return null;
    if (effectiveStaffRoles({ ...account, phone: reviewer.phone }, this.headAdminPhones).length > 0) {
      return null;
    }

    const digest = (code: string) => createHash('sha256').update(code).digest();
    return {
      send: async () => {},
      verify: async (verified: string, code: string) => {
        if (!timingSafeEqual(digest(code), digest(reviewer.code))) {
          throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.');
        }
        return verified;
      },
    };
  }

  /**
   * Texts a code, if this number is allowed one.
   *
   * The same gate as /otp/request, plus limits on the number as a
   * whole, on the address that asks and on all texts together. All are checked
   * before the send, so a refusal costs nothing in SMS.
   */
  async sendOtp(phone: string, visitor?: string): Promise<OtpRequestResult> {
    const reviewerSender = await this.reviewerSenderFor(phone);
    const sender = reviewerSender ?? this.otpSender;
    if (!sender) {
      throw new UpstreamServiceError(
        'OTP_SENDER_UNCONFIGURED',
        'Sending codes is not available right now.',
      );
    }

    // The reviewers' number texts nothing, so nothing is paid for.
    const paid = reviewerSender
      ? undefined
      : {
          total: {
            perHour: this.texts.perHour ?? OTP_TOTAL_TEXTS_PER_HOUR,
            perDay: this.texts.perDay ?? OTP_TOTAL_TEXTS_PER_DAY,
          },
          perAddress: { perHour: OTP_ADDRESS_TEXTS_PER_HOUR, perDay: OTP_ADDRESS_TEXTS_PER_DAY },
        };
    const allowance = await this.recordOtpRequest(
      phone,
      visitor,
      { perWindow: OTP_MAX_TEXTS, windowMinutes: OTP_WINDOW_MINUTES, perDay: OTP_MAX_TEXTS_PER_DAY },
      paid,
    );
    if (!allowance.allowed) return allowance;

    await sender.send(indianMobileOrRefuse(phone));
    return allowance;
  }

  async verifyMsg91AndCreateSession(input: VerifySessionInput): Promise<VerifiedSession> {
    /**
     * Two ways in, one outcome.
     *
     * The website and the app send the number and the code it received; a page
     * loaded earlier may still send an MSG91 access token. Both resolve to a
     * verified phone, and everything below — the account, the session — is
     * identical.
     *
     * Only the code path has a lock, inside verifyCodeOrRefuse. The lock stops
     * guessing at a code, and a token is not a guess: MSG91 has already seen
     * the right code. Refusing one would only let a stranger keep an owner out
     * by asking for codes to their number, or sending wrong ones.
     */
    const phone =
      input.code !== undefined && input.phone !== undefined
        ? await this.verifyCodeOrRefuse(input.phone, input.code, true, input.visitor)
        : await this.verifyAccessToken(input.accessToken ?? '');

    const user = await this.repository.findOrCreateVerifiedUser(phone);

    if (user.disabledAt) {
      throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
    }

    // Signing in successfully is proof the number belongs to whoever asked, so
    // the counter starts clean rather than carrying yesterday's attempts.
    await this.repository.clearOtpAttempts(normalisePhone(phone));

    const sessionToken = randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(
      Date.now() + (input.rememberMe ? PERSISTENT_SESSION_MS : BROWSER_SESSION_MS),
    );

    await this.repository.createSession({
      expiresAt,
      ipAddress: input.ipAddress,
      tokenHash,
      userAgent: input.userAgent,
      userId: user.id,
    });

    return {
      expiresAt,
      response: {
        onboardingRequired: !user.isOnboarded,
        user: {
          id: user.id,
          phone: user.phone,
          fullName: user.fullName,
          role: user.role,
          ...(user.buyerRole ? { buyerRole: user.buyerRole } : {}),
          pincode: user.pincode,
          isOnboarded: user.isOnboarded,
          staffRoles: effectiveStaffRoles(user, this.headAdminPhones),
          blockedAt: user.blockedAt?.toISOString() ?? null,
          blockedReason: user.blockedReason ?? null,
        },
      },
      sessionToken,
    };
  }

  /**
   * Resolves the session cookie to a user, or refuses.
   *
   * A disabled account is rejected here too — otherwise a user disabled after
   * signing in would keep working until their cookie happened to expire.
   *
   * Past STAFF_SESSION_MS a staff account comes back with no staff roles, so
   * whatever reads them treats it as an ordinary customer.
   */
  async requireUser(sessionToken: string | undefined) {
    if (!sessionToken) {
      throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
    }

    const user = await this.repository.findUserBySessionToken(hashSessionToken(sessionToken));

    if (!user) {
      throw new UnauthorizedError('SESSION_INVALID', 'Your session has expired. Sign in again.');
    }

    if (user.disabledAt) {
      throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
    }

    const staffRoles = effectiveStaffRoles(user, this.headAdminPhones);
    const isStaffSessionOver =
      staffRoles.length > 0 && Date.now() - user.sessionCreatedAt.getTime() > STAFF_SESSION_MS;

    return {
      ...user,
      blockedAt: user.blockedAt ?? null,
      blockedReason: user.blockedReason ?? null,
      isStaffSessionOver,
      staffRoles: isStaffSessionOver ? [] : staffRoles,
    };
  }

  /**
   * requireUser for the staff gates, which end a staff session that is over.
   *
   * Revoked, not only refused: the website answers SESSION_INVALID by asking
   * /v1/auth/me, and opens its sign-in window only if that answers 401 too.
   */
  private async requireStaffSession(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);
    if (user.isStaffSessionOver) {
      await this.logout(sessionToken);
      throw new UnauthorizedError(
        'SESSION_INVALID',
        'Your staff session has ended. Sign in again.',
      );
    }
    return user;
  }

  /**
   * Enforces marketplace account blocks without preventing sign-in or reading
   * past invoices / contacting support.
   */
  requireNotBlocked(user: { blockedAt?: Date | null; blockedReason?: string | null }): void {
    if (user.blockedAt) {
      const detail = user.blockedReason
        ? `Your account is currently blocked from this action: ${user.blockedReason}`
        : 'Your account is currently blocked from this action. Please contact support.';
      throw new ForbiddenError('ACCOUNT_BLOCKED', detail);
    }
  }

  async completeOnboarding(
    sessionToken: string | undefined,
    input: OnboardingInput,
  ): Promise<SessionResponse> {
    const current = await this.requireUser(sessionToken);
    // Its first word is shown on what they post, and all of it to owners they contact.
    assertCleanText({ fullName: input.fullName });
    const user = await this.repository.completeOnboarding(current.id, input);

    return {
      onboardingRequired: !user.isOnboarded,
      user: {
        id: user.id,
        phone: user.phone,
        fullName: user.fullName,
        role: user.role,
        ...(user.buyerRole ? { buyerRole: user.buyerRole } : {}),
        pincode: user.pincode,
        isOnboarded: user.isOnboarded,
        staffRoles: effectiveStaffRoles(user, this.headAdminPhones),
        blockedAt: user.blockedAt?.toISOString() ?? null,
        blockedReason: user.blockedReason ?? null,
      },
    };
  }

  /**
   * Like requireUser, but also demands the admin role.
   *
   * 403 rather than 404: the caller is who they say they are, they simply are
   * not allowed. Hiding the admin UI in the client is not a control — this is.
   */
  /** The signed-in user's own profile. */
  /**
   * Whether the signed-in user has verified their identity with DigiLocker,
   * and whether they can start doing so. The DigiLocker connection waits on the
   * client's requester-partner registration and sandbox access, so until it is
   * built nobody can start, and the page says so instead of failing.
   */
  async getVerification(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);
    const verification = await this.repository.findVerification(user.id);
    return {
      isVerified: verification !== null,
      verifiedAt: verification?.verifiedAt.toISOString() ?? null,
      canStart: false,
    };
  }

  async getProfile(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);
    const profile = await this.repository.findProfile(user.id);
    if (!profile) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
    return {
      ...profile,
      blockedAt: profile.blockedAt?.toISOString() ?? null,
      blockedReason: profile.blockedReason ?? null,
      staffRoles: effectiveStaffRoles(
        { phone: profile.phone, role: profile.role, staffRoles: profile.staffRoles },
        this.headAdminPhones,
      ),
    };
  }

  /**
   * Changes the signed-in user's own profile.
   *
   * The user id comes from the session, never from the request body — a body
   * that named its own user id would let anyone edit anyone.
   *
   * The patch is rebuilt from an explicit list rather than forwarded. The
   * route's schema already rejects unknown fields, but this method is reachable
   * from anywhere in the process, and the fields being excluded are the ones
   * that matter: phone is the verified identity the session was issued
   * against, and role decides who can reach the admin endpoints. Neither may be
   * changed by the account that would benefit.
   */
  async updateProfile(sessionToken: string | undefined, patch: ProfilePatch) {
    const user = await this.requireUser(sessionToken);
    const safe = pickProfileFields(patch);
    assertCleanText({ fullName: safe.fullName });

    try {
      const profile = await this.repository.updateProfile(user.id, safe);
      if (!profile) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
      return profile;
    } catch (error) {
      // A unique index on email is what actually prevents two accounts sharing
      // one address; this turns that refusal into something the form can show.
      if (/users_email_key|duplicate key/i.test(String(error))) {
        throw new ConflictError('EMAIL_TAKEN', 'That email already belongs to another account');
      }
      throw error;
    }
  }

  /**
   * Ends the current session.
   *
   * Deliberately silent about whether there was one to end: an endpoint that
   * distinguished "revoked" from "no such session" would confirm to an attacker
   * that a stolen token is still live. Signing out is also the one action that
   * must never fail in a way that leaves the user apparently signed in.
   */
  async logout(sessionToken: string | undefined): Promise<void> {
    if (!sessionToken) return;
    await this.repository.revokeSession(hashSessionToken(sessionToken));
  }

  /**
   * Ends every session of the account but the one asking, and says whose
   * account that is so its phones can stop getting push alerts.
   */
  async logoutOthers(sessionToken: string | undefined): Promise<string> {
    const user = await this.requireUser(sessionToken);
    // requireUser refuses a missing token.
    await this.repository.revokeOtherSessions(user.id, hashSessionToken(sessionToken!));
    return user.id;
  }

  /**
   * Checks a fresh OTP for the signed-in account's own number, and returns it.
   *
   * For confirming something serious while already signed in, such as deleting
   * the account. The same two paths as signing in, and the same lock on codes.
   *
   * Another number is refused before its code is checked: a wrong guess counts
   * against the number named, which must not be somebody else's.
   *
   * The reviewers' fixed code is refused unless the caller asks for it. Only
   * account deletion does.
   */
  async verifyFreshOtp(
    input: { accessToken?: string; phone?: string; code?: string },
    {
      ownPhone,
      visitor,
      allowReviewerCode = false,
    }: {
      /** The signed-in account's number, from its session. */
      ownPhone: string;
      /** Whose wrong codes these are: their network address. */
      visitor?: string;
      allowReviewerCode?: boolean;
    },
  ): Promise<string> {
    const ownOrRefuse = (phone: string) => {
      if (normalisePhone(phone) === ownPhone) return ownPhone;
      throw new ForbiddenError(
        'OTP_WRONG_NUMBER',
        'That code was for a different number from this account’s.',
      );
    };
    const phone =
      input.code !== undefined && input.phone !== undefined
        ? await this.verifyCodeOrRefuse(
            ownOrRefuse(input.phone),
            input.code,
            allowReviewerCode,
            visitor,
          )
        : await this.verifyAccessToken(input.accessToken ?? '');
    return ownOrRefuse(phone);
  }

  /** Refuses a visitor, or a number, that wrong codes have locked. */
  private async refuseIfLocked(phone: string, visitor: string): Promise<void> {
    const lockedUntil = await this.repository.findOtpLock(phone, visitor);
    if (lockedUntil && lockedUntil.getTime() > Date.now()) throw lockedError(lockedUntil);
  }

  private async verifyCodeOrRefuse(
    phone: string,
    code: string,
    allowReviewerCode: boolean,
    visitor = 'unknown',
  ): Promise<string> {
    const reviewerSender = allowReviewerCode ? await this.reviewerSenderFor(phone) : null;
    const sender = reviewerSender ?? this.otpSender;
    if (!sender) {
      throw new UpstreamServiceError(
        'OTP_SENDER_UNCONFIGURED',
        'Sending codes is not available right now.',
      );
    }

    const normalised = indianMobileOrRefuse(phone);

    // Checked before MSG91 is asked, so a locked number cannot keep guessing.
    await this.refuseIfLocked(normalised, visitor);

    // With no text sent lately there is no code to guess, so MSG91 is not asked
    // and nothing counts towards a lock. The reviewers' fixed code is never
    // texted and is always counted.
    if (
      !reviewerSender &&
      !(await this.repository.hasRecentText(normalised, OTP_CODE_CHECK_MINUTES))
    ) {
      throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.');
    }

    try {
      const verified = await sender.verify(normalised, code);
      // Again, because a burst of guesses sent together all pass the first
      // check before any of them has been counted.
      await this.refuseIfLocked(normalised, visitor);
      return verified;
    } catch (error) {
      // Only a wrong code is a guess. MSG91 being down is not the caller's fault.
      if (error instanceof UnauthorizedError) {
        const lock = await this.repository.recordWrongCode(normalised, visitor, {
          perVisitor: OTP_MAX_WRONG_CODES,
          perNumber: OTP_MAX_WRONG_CODES_PER_NUMBER,
          lockMinutes: OTP_LOCK_MINUTES,
        });
        if (lock) throw lockedError(lock);
      }
      throw error;
    }
  }

  /**
   * Records a request for a code and says whether to send one.
   *
   * For a page that sends its code with MSG91's widget, so the server never
   * sees the send itself. This is the gate that page asks first. A client can
   * skip a call it makes itself, so it holds back our own page and no more:
   * guessing at a widget code is MSG91's to stop.
   *
   * `visitor` is whose allowance is spent, their network address. Callers that
   * cannot say who is asking share one allowance.
   */
  async requestOtp(phone: string, visitor?: string): Promise<OtpRequestResult> {
    return this.recordOtpRequest(phone, visitor);
  }

  private async recordOtpRequest(
    phone: string,
    visitor = 'unknown',
    perNumber?: OtpRequestLimits,
    paid?: OtpPaidTextLimits,
  ): Promise<OtpRequestResult> {
    const { lockedUntil, requestCount, texts } = await this.repository.recordOtpRequest(
      indianMobileOrRefuse(phone),
      visitor,
      {
        perWindow: OTP_MAX_REQUESTS,
        windowMinutes: OTP_WINDOW_MINUTES,
        perDay: OTP_MAX_REQUESTS_PER_DAY,
      },
      perNumber,
      paid,
    );
    if (paid && texts) this.warnAtHalf(texts, paid.total);

    if (lockedUntil && lockedUntil.getTime() > Date.now()) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil((lockedUntil.getTime() - Date.now()) / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, OTP_MAX_REQUESTS - requestCount),
      retryAfterSeconds: 0,
    };
  }

  /** An error in the log when the texts sent reach half of a total: time to look. */
  private warnAtHalf(sent: OtpTextTotals, total: OtpTextTotals): void {
    for (const period of ['perHour', 'perDay'] as const) {
      if (sent[period] !== Math.ceil(total[period] / 2)) continue;
      this.texts.logger?.error(
        { sent: sent[period], limit: total[period], period },
        'half of the limit on sign-in texts is used',
      );
    }
  }

  /**
   * Requires `head_admin` OR at least one role in `allowed`.
   * Server-side enforcement for every console endpoint.
   */
  async requireStaffRole(
    sessionToken: string | undefined,
    allowed: readonly StaffRole[],
  ) {
    const user = await this.requireStaffSession(sessionToken);
    if (!hasAnyStaffRole(user.staffRoles, allowed)) {
      throw new ForbiddenError(
        'STAFF_ROLE_REQUIRED',
        'Your staff role does not have permission for this action.',
      );
    }
    return user;
  }

  /**
   * requireStaffRole for money and role changes, which also need a sign-in
   * made in the last STAFF_RECENT_SIGN_IN_MS.
   */
  async requireRecentStaffRole(sessionToken: string | undefined, allowed: readonly StaffRole[]) {
    const user = await this.requireStaffRole(sessionToken, allowed);
    if (Date.now() - user.sessionCreatedAt.getTime() > STAFF_RECENT_SIGN_IN_MS) {
      throw new ForbiddenError('STAFF_SIGN_IN_AGAIN', 'Enter a new sign-in code to do this.');
    }
    return user;
  }

  /** Admits any internal staff account holding at least one console role. */
  async requireAnyStaff(sessionToken: string | undefined) {
    const user = await this.requireStaffSession(sessionToken);
    if (user.staffRoles.length === 0) {
      throw new ForbiddenError(
        'STAFF_ROLE_REQUIRED',
        'This action requires a Buy N Build operations account.',
      );
    }
    return user;
  }

  async requireAdmin(sessionToken: string | undefined) {
    const user = await this.requireStaffSession(sessionToken);

    if (!user.staffRoles.includes('head_admin')) {
      throw new ForbiddenError('ADMIN_REQUIRED', 'This action requires an administrator account');
    }

    return user;
  }

  /** The verification team, and head admins: whoever may check identity applications. */
  async requireVerifier(sessionToken: string | undefined) {
    const user = await this.requireStaffSession(sessionToken);

    if (!hasAnyStaffRole(user.staffRoles, ['verifier'])) {
      throw new ForbiddenError('VERIFIER_REQUIRED', 'This action is for the verification team');
    }

    return user;
  }
}
