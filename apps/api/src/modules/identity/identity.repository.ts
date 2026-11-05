import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { identityVerifications, otpAttempts, sessions, users } from './identity.schema.js';

export interface IdentityUser {
  buyerRole: 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker' | null;
  disabledAt: Date | null;
  fullName: string | null;
  id: string;
  isOnboarded: boolean;
  phone: string;
  /** Where they said they are. The materials catalogue is filtered by it. */
  pincode: string | null;
  role: 'buyer' | 'agent' | 'admin' | 'driver';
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
  addressLine?: string;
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
  addressLine?: string;
  /** No longer asked; kept for app versions that still send it. */
  buyerRole?: 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker';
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
  addressLine: users.addressLine,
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
        pincode: users.pincode,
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
        pincode: users.pincode,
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

  /**
   * Records an OTP request and says whether it is allowed.
   *
   * One statement, not read-then-write: two taps on "resend" a few
   * milliseconds apart would both read a count of 3, both decide they were
   * fine, and both send. `on conflict do update` makes the increment and the
   * decision atomic, which is the only version of this that actually holds a
   * limit.
   *
   * The window rolls over on its own — once it has passed, the count restarts
   * rather than needing anything swept up.
   */
  async recordOtpRequest(phone: string, maxPerWindow: number, windowMinutes: number, lockMinutes: number) {
    const result = await this.database.execute(sql`
      insert into identity.otp_attempts (phone, request_count, window_started_at, last_requested_at)
      values (${phone}, 1, now(), now())
      on conflict (phone) do update set
        -- A live lock is left exactly as it is: asking again must not extend it,
        -- or a script hammering the endpoint would lock the number forever.
        request_count = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.request_count
          when identity.otp_attempts.window_started_at < now() - ${sql.raw(`interval '${windowMinutes} minutes'`)}
            then 1
          else identity.otp_attempts.request_count + 1
        end,
        window_started_at = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.window_started_at
          when identity.otp_attempts.window_started_at < now() - ${sql.raw(`interval '${windowMinutes} minutes'`)}
            then now()
          else identity.otp_attempts.window_started_at
        end,
        locked_until = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.locked_until
          when identity.otp_attempts.window_started_at >= now() - ${sql.raw(`interval '${windowMinutes} minutes'`)}
               and identity.otp_attempts.request_count + 1 > ${maxPerWindow}
            then now() + ${sql.raw(`interval '${lockMinutes} minutes'`)}
          else null
        end,
        last_requested_at = now()
      returning request_count, locked_until
    `);

    // `execute` returns raw driver rows, so the timestamp arrives as a string
    // rather than the Date drizzle's typed queries hand back.
    const record = result.rows[0] as unknown as {
      request_count: number | string;
      locked_until: string | Date | null;
    };

    return {
      lockedUntil: record.locked_until === null ? null : new Date(record.locked_until),
      requestCount: Number(record.request_count),
    };
  }

  /** Reads the lock without recording an attempt — used when verifying. */
  async findOtpLock(phone: string) {
    const [row] = await this.database
      .select({ lockedUntil: otpAttempts.lockedUntil })
      .from(otpAttempts)
      .where(eq(otpAttempts.phone, phone))
      .limit(1);

    return row?.lockedUntil ?? null;
  }

  /** Clears the counter once a number has actually signed in. */
  async clearOtpAttempts(phone: string) {
    await this.database.delete(otpAttempts).where(eq(otpAttempts.phone, phone));
  }

  /** The user's DigiLocker check, if one passed. Only the date leaves here. */
  async findVerification(userId: string) {
    const [row] = await this.database
      .select({ verifiedAt: identityVerifications.verifiedAt })
      .from(identityVerifications)
      .where(eq(identityVerifications.userId, userId))
      .limit(1);
    return row ?? null;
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
        // Undefined leaves a column as it was: not asking is not "none".
        addressLine: input.addressLine?.trim() || undefined,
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
        pincode: users.pincode,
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
