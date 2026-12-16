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
import type { IdentityRepository, OnboardingInput, ProfilePatch } from './identity.repository.js';
import type { ReviewerLogin } from './reviewer-login.js';
import { effectiveStaffRoles, hasAnyStaffRole } from './staff-roles.js';

const PERSISTENT_SESSION_MS = 30 * 24 * 60 * 60 * 1_000;
const BROWSER_SESSION_MS = 24 * 60 * 60 * 1_000;

type Repository = Pick<
  IdentityRepository,
  | 'completeOnboarding'
  | 'createSession'
  | 'findVerification'
  | 'findOrCreateVerifiedUser'
  | 'clearOtpAttempts'
  | 'findOtpLock'
  | 'findProfile'
  | 'findRoleByPhone'
  | 'recordOtpRequest'
  | 'recordWrongCode'
  | 'revokeSession'
  | 'findUserBySessionToken'
  | 'updateProfile'
> &
  Partial<Pick<IdentityRepository, 'ensureHeadAdmin' | 'syncHeadAdminPhones'>>;

interface VerifySessionInput {
  /** The website's path: a token its MSG91 widget obtained. */
  accessToken?: string;
  /** The app's path: the number, and the code that was texted to it. */
  phone?: string;
  code?: string;
  ipAddress?: string;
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
 * Three codes per number, then an hour's lock.
 *
 * The window matches the lock so the counter cannot be outlasted by waiting
 * fifty minutes and asking again — after an hour everything resets together.
 */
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

export const OTP_MAX_REQUESTS = 3;
export const OTP_WINDOW_MINUTES = 60;
export const OTP_LOCK_MINUTES = 60;
/** Sends per number per day: the hourly limit alone still allows dozens a day. */
export const OTP_MAX_REQUESTS_PER_DAY = 10;
/** Wrong codes per number before a lock. A six-digit code cannot be guessed in five. */
export const OTP_MAX_WRONG_CODES = 5;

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
  const minutes = Math.ceil((lockedUntil.getTime() - Date.now()) / 60_000);
  return new TooManyRequestsError(
    'OTP_LOCKED',
    `Too many sign-in attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
  );
}

export class IdentityService {
  constructor(
    private readonly repository: Repository,
    private readonly verifyAccessToken: (accessToken: string) => Promise<string>,
    /**
     * The server-sent path, for the mobile app.
     *
     * The browser widget cannot run in React Native, so the app cannot get an
     * access token the way the website does. Optional so every existing test
     * constructs the service unchanged, and absent means the app path is not
     * configured rather than silently broken.
     */
    private readonly otpSender?: {
      send: (phone: string) => Promise<void>;
      verify: (phone: string, code: string) => Promise<string>;
    },
    /** The app store reviewers' number and fixed code. Absent means the feature is off. */
    private readonly reviewer?: ReviewerLogin,
    /** E.164 phone numbers that are always granted and protected as `head_admin`. */
    private readonly headAdminPhones: readonly string[] = [],
  ) {}

  isProtectedHeadAdminPhone(phone: string): boolean {
    return this.headAdminPhones.includes(phone);
  }

  /** Idempotently ensures existing accounts listed in `HEAD_ADMIN_PHONES` hold `head_admin`. */
  async syncHeadAdminsFromEnv(): Promise<number> {
    if (!this.repository.syncHeadAdminPhones || this.headAdminPhones.length === 0) return 0;
    return this.repository.syncHeadAdminPhones(this.headAdminPhones);
  }

  /**
   * For the reviewers' number, a stand-in for MSG91 that texts nothing and
   * accepts the one fixed code. Everything around it — the request count, the
   * lock, the wrong-code count — is the ordinary path.
   *
   * Null for every other number, and for this one while its account is anything
   * but an ordinary buyer's: a fixed code must never open a staff account.
   * Posting a listing or selling does not change the role.
   */
  private async reviewerSenderFor(phone: string) {
    const reviewer = this.reviewer;
    if (!reviewer || normalisePhone(phone) !== reviewer.phone) return null;
    if (this.headAdminPhones.includes(reviewer.phone)) return null;

    const role = await this.repository.findRoleByPhone(reviewer.phone);
    if (role !== null && role !== 'buyer') return null;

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
   * The same gate the widget path asks first, and for the same reason: it
   * counts requests and refuses a locked number. Here it also stops the send,
   * so a locked number costs nothing in SMS.
   */
  async sendOtp(phone: string): Promise<OtpRequestResult> {
    const sender = (await this.reviewerSenderFor(phone)) ?? this.otpSender;
    if (!sender) {
      throw new UpstreamServiceError(
        'OTP_SENDER_UNCONFIGURED',
        'Sending codes is not available right now.',
      );
    }

    const allowance = await this.requestOtp(phone);
    if (!allowance.allowed) return allowance;

    await sender.send(indianMobileOrRefuse(phone));
    return allowance;
  }

  async verifyMsg91AndCreateSession(input: VerifySessionInput): Promise<VerifiedSession> {
    /**
     * Two ways in, one outcome.
     *
     * The website sends an access token its widget obtained; the app sends the
     * number and the code it received. Both resolve to a verified phone, and
     * everything below — the lock, the account, the session — is identical.
     */
    const phone =
      input.code !== undefined && input.phone !== undefined
        ? await this.verifyCodeOrRefuse(input.phone, input.code, true)
        : await this.verifyAccessToken(input.accessToken ?? '');

    /**
     * The lock is enforced here, not only at the request gate.
     *
     * Nothing forces a client to call /otp/request — it is a call the client
     * makes about itself. Someone driving MSG91's widget directly would sail
     * past a gate that only counted. Checking again at the point a session
     * would be issued is what makes the lock worth having, and it is the last
     * place a bypass has to get through.
     */
    const lockedUntil = await this.repository.findOtpLock(normalisePhone(phone));
    if (lockedUntil && lockedUntil.getTime() > Date.now()) throw lockedError(lockedUntil);

    const user = await this.repository.findOrCreateVerifiedUser(phone);

    if (user.disabledAt) {
      throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
    }

    let resolvedRoles = effectiveStaffRoles(user, this.headAdminPhones);
    if (this.headAdminPhones.includes(user.phone) && this.repository.ensureHeadAdmin) {
      const persisted = await this.repository.ensureHeadAdmin(user.id);
      resolvedRoles = effectiveStaffRoles({ ...user, staffRoles: persisted }, this.headAdminPhones);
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
          staffRoles: resolvedRoles,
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

    return {
      ...user,
      blockedAt: user.blockedAt ?? null,
      blockedReason: user.blockedReason ?? null,
      staffRoles: effectiveStaffRoles(user, this.headAdminPhones),
    };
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

  /** Signed-in user who is neither disabled nor marketplace-blocked. */
  async requireActiveUser(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);
    this.requireNotBlocked(user);
    return user;
  }

  async completeOnboarding(
    sessionToken: string | undefined,
    input: OnboardingInput,
  ): Promise<SessionResponse> {
    const current = await this.requireUser(sessionToken);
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
   * Checks a fresh OTP and returns the number it proves, normalised.
   *
   * For confirming something serious while already signed in, such as deleting
   * the account. The same two paths as signing in, and the same lock: a locked
   * number gets no further here than it would at sign-in.
   *
   * The reviewers' fixed code is refused unless the caller asks for it. Only
   * account deletion does.
   */
  async verifyFreshOtp(
    input: { accessToken?: string; phone?: string; code?: string },
    { allowReviewerCode = false }: { allowReviewerCode?: boolean } = {},
  ): Promise<string> {
    const phone =
      input.code !== undefined && input.phone !== undefined
        ? await this.verifyCodeOrRefuse(input.phone, input.code, allowReviewerCode)
        : await this.verifyAccessToken(input.accessToken ?? '');
    const normalised = normalisePhone(phone);

    const lockedUntil = await this.repository.findOtpLock(normalised);
    if (lockedUntil && lockedUntil.getTime() > Date.now()) {
      throw new TooManyRequestsError('OTP_LOCKED', 'Too many attempts. Try again later.');
    }

    return normalised;
  }

  private async verifyCodeOrRefuse(
    phone: string,
    code: string,
    allowReviewerCode: boolean,
  ): Promise<string> {
    const sender = (allowReviewerCode ? await this.reviewerSenderFor(phone) : null) ?? this.otpSender;
    if (!sender) {
      throw new UpstreamServiceError(
        'OTP_SENDER_UNCONFIGURED',
        'Sending codes is not available right now.',
      );
    }

    const normalised = indianMobileOrRefuse(phone);

    // Checked before MSG91 is asked, so a locked number cannot keep guessing.
    const lockedUntil = await this.repository.findOtpLock(normalised);
    if (lockedUntil && lockedUntil.getTime() > Date.now()) throw lockedError(lockedUntil);

    try {
      return await sender.verify(normalised, code);
    } catch (error) {
      // Only a wrong code is a guess. MSG91 being down is not the caller's fault.
      if (error instanceof UnauthorizedError) {
        const lock = await this.repository.recordWrongCode(
          normalised,
          OTP_MAX_WRONG_CODES,
          OTP_LOCK_MINUTES,
        );
        if (lock) throw lockedError(lock);
      }
      throw error;
    }
  }

  /**
   * Records a request for a code and says whether to send one.
   *
   * MSG91's widget sends the OTP from the browser, so the server never sees
   * the send itself. This is the gate the client asks first — and it is not the
   * only enforcement, because a client can skip a call it makes itself. The
   * lock is checked again when the code is verified, which is the point a
   * bypass would actually have to get through.
   */
  async requestOtp(phone: string): Promise<OtpRequestResult> {
    const normalised = indianMobileOrRefuse(phone);

    const { lockedUntil, requestCount } = await this.repository.recordOtpRequest(
      normalised,
      OTP_MAX_REQUESTS,
      OTP_WINDOW_MINUTES,
      OTP_LOCK_MINUTES,
      OTP_MAX_REQUESTS_PER_DAY,
    );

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

  /**
   * Requires `head_admin` OR at least one role in `allowed`.
   * Server-side enforcement for every console endpoint.
   */
  async requireStaffRole(
    sessionToken: string | undefined,
    allowed: readonly StaffRole[],
  ) {
    const user = await this.requireUser(sessionToken);
    if (!hasAnyStaffRole(user.staffRoles, allowed)) {
      throw new ForbiddenError(
        'STAFF_ROLE_REQUIRED',
        'Your staff role does not have permission for this action.',
      );
    }
    return user;
  }

  /** Admits any internal staff account holding at least one console role. */
  async requireAnyStaff(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);
    if (user.staffRoles.length === 0) {
      throw new ForbiddenError(
        'STAFF_ROLE_REQUIRED',
        'This action requires a Buy N Build operations account.',
      );
    }
    return user;
  }

  async requireAdmin(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);

    if (!user.staffRoles.includes('head_admin')) {
      throw new ForbiddenError('ADMIN_REQUIRED', 'This action requires an administrator account');
    }

    return user;
  }

  /** The verification team, and head admins: whoever may check identity applications. */
  async requireVerifier(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);

    if (!hasAnyStaffRole(user.staffRoles, ['verifier'])) {
      throw new ForbiddenError('VERIFIER_REQUIRED', 'This action is for the verification team');
    }

    return user;
  }
}
