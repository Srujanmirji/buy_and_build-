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

/**
 * The fields a user may change about themselves.
 *
 * Phone is absent because it is the verified identity the session was issued
 * against; changing it belongs behind a fresh OTP, not a profile form. Role and
 * isOnboarded are absent so nobody can promote themselves to admin by editing
 * their own profile.
 */
export interface ProfilePatch {
  buyerRole?: 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker';
  city?: string;
  deliverySpeed?: 'standard' | 'express' | 'scheduled';
  email?: string;
  fullName?: string;
  gstin?: string;
  interestedCategories?: string[];
  pincode?: string;
  whatsappNotifications?: boolean;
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

const SELECT_PROFILE = {
  id: users.id,
  phone: users.phone,
  fullName: users.fullName,
  email: users.email,
  role: users.role,
  buyerRole: users.buyerRole,
  city: users.city,
  pincode: users.pincode,
  gstin: users.gstin,
  deliverySpeed: users.deliverySpeed,
  interestedCategories: users.interestedCategories,
  whatsappNotifications: users.whatsappNotifications,
  isOnboarded: users.isOnboarded,
};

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

  /**
   * Revokes one session by its token.
   *
   * Revoking rather than deleting: the row is the record that this session
   * existed and when it ended, which is what an audit of "who was signed in on
   * that device" needs. `findUserBySessionToken` already refuses a revoked row,
   * so the token stops working the moment this returns.
   */
  async revokeSession(tokenHash: Buffer) {
    await this.database
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
  }

  async findProfile(userId: string) {
    const [row] = await this.database
      .select(SELECT_PROFILE)
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row ?? null;
  }

  /**
   * Applies only the keys actually present.
   *
   * Spreading the whole patch would write `undefined` over every field the form
   * did not send, so editing a name would silently blank the user's city and
   * GSTIN.
   */
  async updateProfile(userId: string, patch: ProfilePatch) {
    const changes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      changes[key] = key === 'email' ? String(value).toLowerCase() : value;
    }

    if (Object.keys(changes).length === 0) return this.findProfile(userId);

    const [row] = await this.database
      .update(users)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning(SELECT_PROFILE);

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
