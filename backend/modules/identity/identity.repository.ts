import { and, eq, gt, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sessions, users } from './identity.schema.js';

export interface IdentityUser {
  buyerRole: 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker' | null;
  disabledAt: Date | null;
  fullName: string | null;
  id: string;
  isOnboarded: boolean;
  phone: string;
  role: 'buyer' | 'agent' | 'admin';
}

export interface OnboardingInput {
  buyerRole: 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker';
  city: string;
  deliverySpeed: 'standard' | 'express' | 'scheduled';
  email?: string;
  fullName: string;
  gstin?: string;
  interestedCategories: string[];
  pincode: string;
  whatsappNotifications: boolean;
}

interface CreateSessionInput {
  expiresAt: Date;
  ipAddress?: string;
  tokenHash: Buffer;
  userAgent?: string;
  userId: string;
}

export class IdentityRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async findOrCreateVerifiedUser(phone: string): Promise<IdentityUser> {
    const verifiedAt = new Date();
    const [user] = await this.database
      .insert(users)
      .values({ phone, phoneVerifiedAt: verifiedAt })
      .onConflictDoUpdate({
        target: users.phone,
        set: { phoneVerifiedAt: verifiedAt },
      })
      .returning({
        buyerRole: users.buyerRole,
        disabledAt: users.disabledAt,
        fullName: users.fullName,
        id: users.id,
        isOnboarded: users.isOnboarded,
        phone: users.phone,
        role: users.role,
      });

    if (!user) {
      throw new Error('Verified user insert returned no row');
    }

    return user;
  }

  /**
   * Resolves a session cookie to its user.
   *
   * Expiry and revocation are filtered in SQL rather than checked afterwards,
   * so an expired or revoked session simply has no row to return — there is no
   * branch where a caller can forget to test the flag.
   */
  async findUserBySessionToken(tokenHash: Buffer): Promise<IdentityUser | null> {
    const [row] = await this.database
      .select({
        buyerRole: users.buyerRole,
        disabledAt: users.disabledAt,
        fullName: users.fullName,
        id: users.id,
        isOnboarded: users.isOnboarded,
        phone: users.phone,
        role: users.role,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async completeOnboarding(userId: string, input: OnboardingInput): Promise<IdentityUser> {
    const [user] = await this.database
      .update(users)
      .set({
        buyerRole: input.buyerRole,
        city: input.city,
        deliverySpeed: input.deliverySpeed,
        email: input.email?.toLowerCase(),
        fullName: input.fullName,
        gstin: input.gstin,
        interestedCategories: input.interestedCategories,
        isOnboarded: true,
        pincode: input.pincode,
        whatsappNotifications: input.whatsappNotifications,
      })
      .where(eq(users.id, userId))
      .returning({
        buyerRole: users.buyerRole,
        disabledAt: users.disabledAt,
        fullName: users.fullName,
        id: users.id,
        isOnboarded: users.isOnboarded,
        phone: users.phone,
        role: users.role,
      });

    if (!user) {
      throw new Error('Onboarding update matched no user');
    }

    return user;
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    await this.database.insert(sessions).values({
      expiresAt: input.expiresAt,
      ipAddress: input.ipAddress,
      tokenHash: input.tokenHash,
      userAgent: input.userAgent,
      userId: input.userId,
    });
  }
}
