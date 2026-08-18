import { createHash, randomBytes } from 'node:crypto';

import type { SessionResponse } from '@buybuild/contracts/types';

import { ConflictError, ForbiddenError, UnauthorizedError } from '../../src/http/app-error.js';
import type { IdentityRepository, OnboardingInput, ProfilePatch } from './identity.repository.js';

const PERSISTENT_SESSION_MS = 30 * 24 * 60 * 60 * 1_000;
const BROWSER_SESSION_MS = 24 * 60 * 60 * 1_000;

type Repository = Pick<
  IdentityRepository,
  | 'completeOnboarding'
  | 'createSession'
  | 'findOrCreateVerifiedUser'
  | 'findProfile'
  | 'revokeSession'
  | 'findUserBySessionToken'
  | 'updateProfile'
>;

interface VerifySessionInput {
  accessToken: string;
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

export class IdentityService {
  constructor(
    private readonly repository: Repository,
    private readonly verifyAccessToken: (accessToken: string) => Promise<string>,
  ) {}

  async verifyMsg91AndCreateSession(input: VerifySessionInput): Promise<VerifiedSession> {
    const phone = await this.verifyAccessToken(input.accessToken);
    const user = await this.repository.findOrCreateVerifiedUser(phone);

    if (user.disabledAt) {
      throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
    }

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
          isOnboarded: user.isOnboarded,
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
        isOnboarded: user.isOnboarded,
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
  async getProfile(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);
    const profile = await this.repository.findProfile(user.id);
    if (!profile) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
    return profile;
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

  async requireAdmin(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);

    if (user.role !== 'admin') {
      throw new ForbiddenError('ADMIN_REQUIRED', 'This action requires an administrator account');
    }

    return user;
  }
}
