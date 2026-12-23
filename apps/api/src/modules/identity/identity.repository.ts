import { createHash } from 'node:crypto';

import type { StaffRole } from '@buybuild/contracts/types';
import { and, desc, eq, gt, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { Executor } from '../notifications/notifications.repository.js';
import { erasedPhone } from './erased-phone.js';
import {
  agentApplicationDocuments,
  agentApplications,
  identityVerifications,
  otpAttempts,
  otpChallenges,
  sellerApplicationDocuments,
  sellerApplications,
  sellers,
  sessions,
  staffRoles,
  users,
} from './identity.schema.js';

export interface IdentityUser {
  blockedAt?: Date | null;
  blockedReason?: string | null;
  buyerRole: 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker' | null;
  disabledAt: Date | null;
  fullName: string | null;
  id: string;
  isOnboarded: boolean;
  phone: string;
  /** Where they said they are. The materials catalogue is filtered by it. */
  pincode: string | null;
  role: 'buyer' | 'agent' | 'admin' | 'driver' | 'verifier';
  staffRoles?: StaffRole[];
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

const STAFF_ROLES_SQL = sql<StaffRole[]>`coalesce((select array_agg(sr.staff_role order by sr.staff_role) from identity.staff_roles sr where sr.user_id = identity.users.id), '{}'::text[])`;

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
  blockedAt: users.blockedAt,
  blockedReason: users.blockedReason,
  staffRoles: STAFF_ROLES_SQL,
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What `failed_code_count` holds while wrong codes have a number locked.
 *
 * `locked_until` is one column for two locks: out of texts, and too many wrong
 * codes. Only the second may refuse a code, so this marks which one it is.
 */
const LOCKED_BY_WRONG_CODES = -1;

/** How many requests in one window, and in one day. */
export interface OtpRequestLimits {
  perWindow: number;
  windowMinutes: number;
  perDay: number;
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
        blockedAt: users.blockedAt,
        blockedReason: users.blockedReason,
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

    const roles = await this.listStaffRoles(user.id);
    return { ...user, staffRoles: roles };
  }

  async listStaffRoles(userId: string): Promise<StaffRole[]> {
    const rows = await this.database
      .select({ staffRole: staffRoles.staffRole })
      .from(staffRoles)
      .where(eq(staffRoles.userId, userId));
    return rows.map((row) => row.staffRole as StaffRole);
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
        blockedAt: users.blockedAt,
        blockedReason: users.blockedReason,
        buyerRole: users.buyerRole,
        pincode: users.pincode,
        disabledAt: users.disabledAt,
        fullName: users.fullName,
        id: users.id,
        isOnboarded: users.isOnboarded,
        phone: users.phone,
        role: users.role,
        staffRoles: STAFF_ROLES_SQL,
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
   * Counted per number and visitor together, so somebody asking for codes to a
   * number that is not theirs uses up their own allowance and not its owner's.
   * A request that will cost a text is also counted against the number as a
   * whole, whoever asks. A refused request is not recorded: asking again must
   * not extend the wait.
   *
   * One request at a time per number. Two taps on "resend" a few milliseconds
   * apart would otherwise both read a count of 2, and both send.
   */
  async recordOtpRequest(
    phone: string,
    visitor: string,
    perVisitor: OtpRequestLimits,
    /** Set when this server will send a text. */
    perNumber?: OtpRequestLimits,
  ): Promise<{ lockedUntil: Date | null; requestCount: number }> {
    return this.database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`otp-request:${phone}`}, 0))`);

      const now = new Date();
      // MSG91 makes and checks the codes, so `otp_challenges` holds none: a row
      // is one request, and `code_hash` says which visitor made it. The daily
      // purge and account deletion already clear the table.
      const codeHash = createHash('sha256').update(`${phone}|${visitor}`).digest();
      const requests = await tx
        .select({ at: otpChallenges.createdAt })
        .from(otpChallenges)
        .where(
          and(
            eq(otpChallenges.phone, phone),
            eq(otpChallenges.codeHash, codeHash),
            gt(otpChallenges.createdAt, new Date(now.getTime() - DAY_MS)),
          ),
        )
        .orderBy(desc(otpChallenges.createdAt))
        .limit(perVisitor.perDay);

      // The Nth newest request leaving the window is what makes room for one more.
      const hourMs = perVisitor.windowMinutes * 60_000;
      const freeAt = Math.max(
        (requests[perVisitor.perWindow - 1]?.at.getTime() ?? 0) + hourMs,
        (requests[perVisitor.perDay - 1]?.at.getTime() ?? 0) + DAY_MS,
      );
      const requestCount = requests.filter(({ at }) => at.getTime() > now.getTime() - hourMs).length;
      if (freeAt > now.getTime()) return { lockedUntil: new Date(freeAt), requestCount };

      if (perNumber) {
        const lockedUntil = await this.countText(tx, phone, perNumber);
        if (lockedUntil && lockedUntil > now) return { lockedUntil, requestCount };
      }

      await tx.insert(otpChallenges).values({ phone, codeHash, createdAt: now, expiresAt: now });
      return { lockedUntil: null, requestCount: requestCount + 1 };
    });
  }

  /**
   * Counts a text against the number, and returns its lock if it has one.
   *
   * The windows roll over on their own — once one has passed, the count
   * restarts rather than needing anything swept up.
   */
  private async countText(
    db: Executor,
    phone: string,
    { perWindow, windowMinutes, perDay }: OtpRequestLimits,
  ): Promise<Date | null> {
    const result = await db.execute(sql`
      insert into identity.otp_attempts
        (phone, request_count, window_started_at, last_requested_at, day_request_count, day_started_at)
      values (${phone}, 1, now(), now(), 1, now())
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
        day_request_count = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.day_request_count
          when identity.otp_attempts.day_started_at < now() - interval '1 day' then 1
          else identity.otp_attempts.day_request_count + 1
        end,
        day_started_at = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.day_started_at
          when identity.otp_attempts.day_started_at < now() - interval '1 day' then now()
          else identity.otp_attempts.day_started_at
        end,
        -- The daily cap is checked first: its lock runs to the end of the day,
        -- where the hourly one would let the number start again in an hour.
        locked_until = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.locked_until
          when identity.otp_attempts.day_started_at >= now() - interval '1 day'
               and identity.otp_attempts.day_request_count + 1 > ${perDay}
            then identity.otp_attempts.day_started_at + interval '1 day'
          when identity.otp_attempts.window_started_at >= now() - ${sql.raw(`interval '${windowMinutes} minutes'`)}
               and identity.otp_attempts.request_count + 1 > ${perWindow}
            then now() + ${sql.raw(`interval '${windowMinutes} minutes'`)}
          else null
        end,
        failed_code_count = case
          when identity.otp_attempts.locked_until > now() then identity.otp_attempts.failed_code_count
          else greatest(identity.otp_attempts.failed_code_count, 0)
        end,
        last_requested_at = now()
      returning locked_until
    `);

    // `execute` returns raw driver rows, so the timestamp arrives as a string
    // rather than the Date drizzle's typed queries hand back.
    const record = result.rows[0] as unknown as { locked_until: string | Date | null };
    return record.locked_until === null ? null : new Date(record.locked_until);
  }

  /**
   * The lock that wrong codes put on a number, without recording anything.
   * A number that is only out of texts is not locked here: whoever holds the
   * right code may still use it.
   */
  async findOtpLock(phone: string) {
    const [row] = await this.database
      .select({ lockedUntil: otpAttempts.lockedUntil })
      .from(otpAttempts)
      .where(and(eq(otpAttempts.phone, phone), lt(otpAttempts.failedCodeCount, 0)))
      .limit(1);

    return row?.lockedUntil ?? null;
  }

  /**
   * Counts a wrong code, and locks the number once there have been `maxWrong`.
   *
   * The count restarts after each lock, so the next lock needs as many fresh
   * guesses. Returns the lock, or null while guesses remain.
   */
  async recordWrongCode(phone: string, maxWrong: number, lockMinutes: number) {
    const isLocked = sql`identity.otp_attempts.failed_code_count < 0 and identity.otp_attempts.locked_until > now()`;
    const wrongCodes = sql`greatest(identity.otp_attempts.failed_code_count, 0) + 1`;
    const result = await this.database.execute(sql`
      insert into identity.otp_attempts (phone, failed_code_count)
      values (${phone}, 1)
      on conflict (phone) do update set
        failed_code_count = case
          when ${isLocked} then identity.otp_attempts.failed_code_count
          when ${wrongCodes} >= ${maxWrong} then ${LOCKED_BY_WRONG_CODES}
          else ${wrongCodes}
        end,
        -- This may end a longer wait for texts early. The counts behind that
        -- wait are kept, so the next request for a text starts it again.
        locked_until = case
          when ${isLocked} then identity.otp_attempts.locked_until
          when ${wrongCodes} >= ${maxWrong}
            then now() + ${sql.raw(`interval '${lockMinutes} minutes'`)}
          else identity.otp_attempts.locked_until
        end
      returning case when failed_code_count < 0 then locked_until end as locked_until
    `);
    const record = result.rows[0] as unknown as { locked_until: string | Date | null };
    return record.locked_until === null ? null : new Date(record.locked_until);
  }

  /**
   * Clears the counts once a number has actually signed in.
   *
   * A live lock for wrong codes stays. It is no obstacle to the owner on the
   * website, and lifting it would hand whoever is guessing five more tries.
   */
  async clearOtpAttempts(phone: string) {
    await this.database.delete(otpChallenges).where(eq(otpChallenges.phone, phone));
    await this.database
      .delete(otpAttempts)
      .where(
        and(
          eq(otpAttempts.phone, phone),
          or(
            gte(otpAttempts.failedCodeCount, 0),
            isNull(otpAttempts.lockedUntil),
            lt(otpAttempts.lockedUntil, sql`now()`),
          ),
        ),
      );
  }

  /** The role and staff roles on this number's account, or null when the number has no account. */
  async findRolesByPhone(phone: string) {
    const [row] = await this.database
      .select({ role: users.role, staffRoles: STAFF_ROLES_SQL })
      .from(users)
      .where(eq(users.phone, phone))
      .limit(1);
    return row ?? null;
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
        blockedAt: users.blockedAt,
        blockedReason: users.blockedReason,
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

    return { ...user, staffRoles: await this.listStaffRoles(user.id) };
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

  /** The seller this account runs, if any: orders and payouts are keyed by it. */
  /** On `db` when given, such as account deletion's own transaction. */
  async findSellerId(userId: string, db: Executor = this.database): Promise<string | null> {
    const [row] = await db
      .select({ id: sellers.id })
      .from(sellers)
      .where(eq(sellers.userId, userId))
      .limit(1);
    return row?.id ?? null;
  }

  /**
   * Deletes what sign-in leaves behind once it is no use: sessions a day after
   * they expired or were revoked (they hold IP addresses), sign-in codes a day
   * after they expired, and per-phone attempt counters untouched for 30 days —
   * longer than any lock or daily cap they enforce. Run daily; safe to run on
   * several instances at once.
   */
  async purgeExpiredSignIns(now = new Date()) {
    const dayAgo = new Date(now.getTime() - DAY_MS);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [deletedSessions, deletedCodes, deletedCounters] = await Promise.all([
      this.database
        .delete(sessions)
        .where(or(lt(sessions.expiresAt, dayAgo), lt(sessions.revokedAt, dayAgo)))
        .returning({ id: sessions.id }),
      this.database
        .delete(otpChallenges)
        .where(lt(otpChallenges.expiresAt, dayAgo))
        .returning({ id: otpChallenges.id }),
      this.database
        .delete(otpAttempts)
        .where(
          and(
            lt(otpAttempts.lastRequestedAt, monthAgo),
            or(isNull(otpAttempts.lockedUntil), lt(otpAttempts.lockedUntil, now)),
          ),
        )
        .returning({ phone: otpAttempts.phone }),
    ]);
    return {
      sessions: deletedSessions.length,
      codes: deletedCodes.length,
      counters: deletedCounters.length,
    };
  }

  /**
   * Erases an account in one transaction: the other modules' parts first, through
   * `alsoInTransaction`, then identity's own. All or nothing, so a failure part
   * way leaves the account exactly as it was.
   *
   * The row is locked first, so two deletions racing each other run one after
   * the other, and the second finds the account already disabled and does
   * nothing. Returns the storage keys of files whose rows were deleted, for
   * the caller to remove once the transaction has committed: identity
   * documents, and whatever `alsoInTransaction` returned for the other
   * modules. Null when there was nothing left to erase.
   */
  async eraseAccount(
    userId: string,
    alsoInTransaction: (tx: Executor, account: { id: string; phone: string }) => Promise<string[]>,
  ): Promise<{ storageKeys: string[] } | null> {
    return this.database.transaction(async (tx) => {
      const [user] = await tx
        .select({ phone: users.phone, disabledAt: users.disabledAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!user || user.disabledAt !== null) return null;

      const moduleKeys = await alsoInTransaction(tx, { id: userId, phone: user.phone });

      const now = new Date();
      // Deleted, not revoked: a session row holds the IP address and device it
      // was used from, which is the person's data like the rest.
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      await tx.delete(staffRoles).where(eq(staffRoles.userId, userId));
      await tx.delete(identityVerifications).where(eq(identityVerifications.userId, userId));
      await tx.delete(otpChallenges).where(eq(otpChallenges.phone, user.phone));
      await tx.delete(otpAttempts).where(eq(otpAttempts.phone, user.phone));

      const sellerApps = tx
        .select({ id: sellerApplications.id })
        .from(sellerApplications)
        .where(eq(sellerApplications.userId, userId));
      const agentApps = tx
        .select({ id: agentApplications.id })
        .from(agentApplications)
        .where(eq(agentApplications.userId, userId));
      const sellerDocs = await tx
        .delete(sellerApplicationDocuments)
        .where(inArray(sellerApplicationDocuments.applicationId, sellerApps))
        .returning({ key: sellerApplicationDocuments.storageKey });
      const agentDocs = await tx
        .delete(agentApplicationDocuments)
        .where(inArray(agentApplicationDocuments.applicationId, agentApps))
        .returning({ key: agentApplicationDocuments.storageKey });

      // The applications stay as the record of what was reviewed; what
      // identifies the person on them goes. A seller's business name and GSTIN
      // stay, as they are printed on invoices that must be kept.
      await tx
        .update(sellerApplications)
        .set({
          aadhaarLast4: null,
          panNumber: null,
          panEnc: null,
          panLast4: null,
          bankAccountLast4: null,
          ifscCode: null,
          accountHolderName: null,
          wizardData: {},
        })
        .where(eq(sellerApplications.userId, userId));
      await tx
        .update(agentApplications)
        .set({
          aadhaarLast4: null,
          panNumber: null,
          panEnc: null,
          panLast4: null,
          // An agent's RERA registration is theirs, not the agency's: it names them.
          reraNumber: null,
          reraState: null,
          reraVerifiedAt: null,
          reraVerifiedBy: null,
          wizardData: {},
        })
        .where(eq(agentApplications.userId, userId));
      await tx.update(sellers).set({ status: 'suspended' }).where(eq(sellers.userId, userId));

      await tx
        .update(users)
        .set({
          phone: erasedPhone(userId),
          phoneVerifiedAt: null,
          email: null,
          emailVerifiedAt: null,
          passwordHash: null,
          fullName: null,
          buyerRole: null,
          city: null,
          pincode: null,
          addressLine: null,
          interestedCategories: [],
          gstin: null,
          whatsappNotifications: false,
          disabledAt: now,
          updatedAt: now,
        })
        .where(eq(users.id, userId));

      return {
        storageKeys: [...[...sellerDocs, ...agentDocs].map((doc) => doc.key), ...moduleKeys],
      };
    });
  }
}
