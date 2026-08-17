import { createHash, randomBytes } from 'node:crypto';

import type { SessionResponse } from '@buybuild/contracts/types';

import { ForbiddenError, UnauthorizedError } from '../../src/http/app-error.js';
import type { IdentityRepository, OnboardingInput } from './identity.repository.js';

const PERSISTENT_SESSION_MS = 30 * 24 * 60 * 60 * 1_000;
const BROWSER_SESSION_MS = 24 * 60 * 60 * 1_000;

type Repository = Pick<
  IdentityRepository,
  'completeOnboarding' | 'createSession' | 'findOrCreateVerifiedUser' | 'findUserBySessionToken'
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
  async requireAdmin(sessionToken: string | undefined) {
    const user = await this.requireUser(sessionToken);

    if (user.role !== 'admin') {
      throw new ForbiddenError('ADMIN_REQUIRED', 'This action requires an administrator account');
    }

    return user;
  }
}
