import { createHash, randomBytes } from 'node:crypto';

import type { SessionResponse } from '@buybuild/contracts/types';

import { UnauthorizedError } from '../../src/http/app-error.js';
import type { IdentityRepository } from './identity.repository.js';

const PERSISTENT_SESSION_MS = 30 * 24 * 60 * 60 * 1_000;
const BROWSER_SESSION_MS = 24 * 60 * 60 * 1_000;

type Repository = Pick<IdentityRepository, 'createSession' | 'findOrCreateVerifiedUser'>;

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
    const tokenHash = createHash('sha256').update(sessionToken).digest();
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
}
