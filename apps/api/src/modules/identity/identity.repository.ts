import type { StaffRole } from '@buybuild/contracts/types';
import { and, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { ConflictError } from '../../platform/http/app-error.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { queueFileDeletion } from '../files/file-deletions.js';
import { erasedPhone } from './erased-phone.js';
import {
  DAY_MS,
  HOUR_MS,
  type OtpPaidTextLimits,
  type OtpRequestLimits,
  type OtpTextTotals,
  type OtpWrongCodeLimits,
  ROW,
  roomAt,
  visitorHash,
} from './otp-rows.js';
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

/** What a number change is checked against, read under the account's row lock. */
export type LockedAccount = Pick<
  IdentityUser,
  'blockedAt' | 'blockedReason' | 'disabledAt' | 'phone' | 'role' | 'staffRoles'
>;

/**
 * The unique constraint decides two accounts racing for one number. Anything
 * else is passed on without the query's parameters, which hold the number and
 * would be logged.
 */
function phoneUpdateError(error: unknown): Error {
  let cause = error;
  while (cause instanceof Error && cause.cause instanceof Error) cause = cause.cause;
  const { code, constraint, message } = (cause ?? {}) as { code?: string; constraint?: string; message?: string };
  if (code === '23505' && constraint === 'users_phone_unique') return phoneInUse();
  return Object.assign(new Error(`Changing a phone number failed: ${message}`), { code });
}

export function phoneInUse(): ConflictError {
  return new ConflictError(
    'PHONE_IN_USE',
    'That number already has an account. Sign in with it instead, or use another number.',
  );
}

/**
 * The unique constraint is what stops two accounts sharing one email; this makes
 * its refusal something a form can show. Drizzle wraps the driver's error.
 */
function throwEmailTaken(error: unknown): never {
  let cause = error;
  while (cause instanceof Error && cause.cause instanceof Error) cause = cause.cause;
  const { code, constraint } = (cause ?? {}) as { code?: string; constraint?: string };
  if (code === '23505' && constraint === 'users_email_unique') {
    throw new ConflictError('EMAIL_TAKEN', 'That email already belongs to another account');
  }
  throw error;
}

/**
 * What `failed_code_count` holds while wrong codes have a number locked.
 *
 * `locked_until` is one column for two locks: out of texts, and too many wrong
 * codes. Only the second may refuse a code, so this marks which one it is.
 */
const LOCKED_BY_WRONG_CODES = -1;

function confirmedSession(tokenHash: Buffer, since: Date) {
  return and(
    eq(sessions.tokenHash, tokenHash),
    isNull(sessions.revokedAt),
    gt(sessions.phoneConfirmedAt, since),
  );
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
  async findUserBySessionToken(
    tokenHash: Buffer,
  ): Promise<(IdentityUser & { sessionCreatedAt: Date }) | null> {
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
        sessionCreatedAt: sessions.createdAt,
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

  /** Revokes every live session of the account but the one kept, in one statement. */
  async revokeOtherSessions(userId: string, keepTokenHash: Buffer, db: Executor = this.database) {
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(sessions.userId, userId), isNull(sessions.revokedAt), ne(sessions.tokenHash, keepTokenHash)),
      );
  }

  /**
   * Records an OTP request and says whether it is allowed.
   *
   * Counted per number and visitor together, so somebody asking for codes to a
   * number that is not theirs uses up their own allowance and not its owner's.
   * A request that will cost a text is also counted against the number as a
   * whole, whoever asks, and against the address that asked, whatever the
   * number. A refused request is not recorded: asking again must not extend
   * the wait.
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
    /** Set when that text is paid for. */
    paid?: OtpPaidTextLimits,
  ): Promise<{
    lockedUntil: Date | null;
    requestCount: number;
    /** How many paid texts this one makes, this hour and today. */
    texts?: OtpTextTotals;
  }> {
    return this.database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`otp-request:${phone}`}, 0))`);

      // A code sent now could not be used, so it is not sent. The widget's gate
      // (/otp/request) skips this: that sign-in is a token, which this lock does
      // not refuse.
      if (perNumber) {
        const [lock] = await tx
          .select({ until: otpChallenges.expiresAt })
          .from(otpChallenges)
          .where(this.liveRows(phone, ROW.lock, visitor))
          .limit(1);
        if (lock) return { lockedUntil: lock.until, requestCount: 0 };
      }

      const now = new Date();
      const codeHash = visitorHash(phone, visitor);
      const requests = await tx
        .select({ at: otpChallenges.createdAt })
        .from(otpChallenges)
        .where(
          and(
            eq(otpChallenges.phone, phone),
            eq(otpChallenges.codeHash, codeHash),
            inArray(otpChallenges.attempts, [ROW.ask, ROW.text]),
            gt(otpChallenges.createdAt, new Date(now.getTime() - DAY_MS)),
          ),
        )
        .orderBy(desc(otpChallenges.createdAt))
        .limit(perVisitor.perDay);

      const hourMs = perVisitor.windowMinutes * 60_000;
      const freeAt = roomAt(
        requests,
        { perHour: perVisitor.perWindow, perDay: perVisitor.perDay },
        hourMs,
      );
      const requestCount = requests.filter(({ at }) => at.getTime() > now.getTime() - hourMs).length;
      if (freeAt > now.getTime()) return { lockedUntil: new Date(freeAt), requestCount };

      // Asked before the number is counted, so a refusal spends none of its texts.
      let texts: OtpTextTotals | undefined;
      const address = { phone: '', codeHash: visitorHash('', visitor) };
      if (paid) {
        // One send at a time, so a burst to many numbers is counted like any other.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('otp-texts', 0))`);
        const mine = await this.countTexts(tx, now, paid.perAddress, address.codeHash);
        const sent = await this.countTexts(tx, now, paid.total);
        const room = Math.max(mine.freeAt, sent.freeAt);
        if (room > now.getTime()) return { lockedUntil: new Date(room), requestCount };
        texts = { perHour: sent.perHour + 1, perDay: sent.perDay + 1 };
      }

      if (perNumber) {
        const lockedUntil = await this.countText(tx, phone, perNumber);
        if (lockedUntil && lockedUntil > now) return { lockedUntil, requestCount };
      }

      const row = { createdAt: now, expiresAt: now };
      await tx
        .insert(otpChallenges)
        .values([
          { ...row, phone, codeHash, attempts: paid ? ROW.text : ROW.ask },
          ...(paid ? [{ ...row, ...address, attempts: ROW.addressText }] : []),
        ]);
      return { lockedUntil: null, requestCount: requestCount + 1, texts };
    });
  }

  /**
   * The paid texts to every number in the last hour and day, or only those one
   * address asked for, and when there is room for one more.
   * ponytail: scans the table, which the daily purge keeps to about two days.
   */
  private async countTexts(db: Executor, now: Date, limits: OtpTextTotals, address?: Buffer) {
    const rows = await db
      .select({ at: otpChallenges.createdAt })
      .from(otpChallenges)
      .where(
        and(
          address === undefined
            ? eq(otpChallenges.attempts, ROW.text)
            : and(
                eq(otpChallenges.attempts, ROW.addressText),
                eq(otpChallenges.phone, ''),
                eq(otpChallenges.codeHash, address),
              ),
          gt(otpChallenges.createdAt, new Date(now.getTime() - DAY_MS)),
        ),
      )
      .orderBy(desc(otpChallenges.createdAt))
      .limit(limits.perDay);

    return {
      perHour: rows.filter(({ at }) => at.getTime() > now.getTime() - HOUR_MS).length,
      perDay: rows.length,
      freeAt: roomAt(rows, limits),
    };
  }

  /** Whether this server has texted the number lately, so there is a code to check. */
  async hasRecentText(phone: string, minutes: number): Promise<boolean> {
    const [row] = await this.database
      .select({ id: otpChallenges.id })
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.phone, phone),
          eq(otpChallenges.attempts, ROW.text),
          gt(otpChallenges.createdAt, new Date(Date.now() - minutes * 60_000)),
        ),
      )
      .limit(1);
    return row !== undefined;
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
   * The lock that wrong codes put on this visitor or on the whole number,
   * without recording anything. A number that is only out of texts is not
   * locked here: whoever holds the right code may still use it.
   */
  async findOtpLock(phone: string, visitor: string) {
    const [[forVisitor], [forNumber]] = await Promise.all([
      this.database
        .select({ lockedUntil: otpChallenges.expiresAt })
        .from(otpChallenges)
        .where(this.liveRows(phone, ROW.lock, visitor))
        .limit(1),
      this.database
        .select({ lockedUntil: otpAttempts.lockedUntil })
        .from(otpAttempts)
        .where(and(eq(otpAttempts.phone, phone), lt(otpAttempts.failedCodeCount, 0)))
        .limit(1),
    ]);
    const forNumberUntil = forNumber?.lockedUntil;
    if (forNumberUntil && forNumberUntil.getTime() > Date.now()) return forNumberUntil;
    return forVisitor?.lockedUntil ?? null;
  }

  /** This visitor's unexpired rows of one kind for a number, or everyone's. */
  private liveRows(phone: string, kind: number, visitor?: string) {
    return and(
      eq(otpChallenges.phone, phone),
      visitor === undefined ? undefined : eq(otpChallenges.codeHash, visitorHash(phone, visitor)),
      eq(otpChallenges.attempts, kind),
      gt(otpChallenges.expiresAt, new Date()),
    );
  }

  /**
   * Counts a wrong code against this visitor and against the number, and locks
   * whichever has run out of guesses. The visitor's limit is the lower one, so
   * a stranger's guesses lock the stranger and not the owner.
   *
   * A wrong code counts for `lockMinutes`, so one visitor coming back after
   * each lock never adds up to the limit on the number.
   *
   * Returns the lock, or null while guesses remain.
   */
  async recordWrongCode(phone: string, visitor: string, limits: OtpWrongCodeLimits) {
    return this.database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`otp-request:${phone}`}, 0))`);
      const until = new Date(Date.now() + limits.lockMinutes * 60_000);
      const row = { phone, codeHash: visitorHash(phone, visitor), expiresAt: until };
      await tx.insert(otpChallenges).values({ ...row, attempts: ROW.wrongCode });
      const live = (who?: string) =>
        tx.$count(otpChallenges, this.liveRows(phone, ROW.wrongCode, who));

      const isVisitorOut = (await live(visitor)) >= limits.perVisitor;
      if (isVisitorOut) await tx.insert(otpChallenges).values({ ...row, attempts: ROW.lock });

      if ((await live()) >= limits.perNumber) {
        await this.lockNumber(tx, phone, until);
        return until;
      }
      return isVisitorOut ? until : null;
    });
  }

  private async lockNumber(db: Executor, phone: string, until: Date): Promise<void> {
    // This may end a longer wait for texts early. The counts behind that wait
    // are kept, so the next request for a text starts it again.
    const lock = { failedCodeCount: LOCKED_BY_WRONG_CODES, lockedUntil: until };
    await db
      .insert(otpAttempts)
      .values({ phone, ...lock })
      .onConflictDoUpdate({ target: otpAttempts.phone, set: lock });
  }

  /**
   * Clears the counts once a number has actually signed in.
   *
   * A live lock for wrong codes stays: lifting it would hand whoever is
   * guessing five more tries.
   * A text stays counted against the total, with nothing left that says whose
   * it was.
   */
  async clearOtpAttempts(phone: string) {
    await this.database
      .update(otpChallenges)
      .set({ phone: '', codeHash: Buffer.alloc(0) })
      .where(and(eq(otpChallenges.phone, phone), eq(otpChallenges.attempts, ROW.text)));
    await this.database
      .delete(otpChallenges)
      .where(
        and(
          eq(otpChallenges.phone, phone),
          inArray(otpChallenges.attempts, [ROW.ask, ROW.wrongCode]),
        ),
      );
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
      if (key === 'email') changes[key] = String(value).toLowerCase();
      // An empty address clears it.
      else if (key === 'addressLine') changes[key] = String(value).trim() || null;
      else changes[key] = value;
    }

    if (Object.keys(changes).length === 0) return this.findProfile(userId);

    const [row] = await this.database
      .update(users)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning(SELECT_PROFILE)
      .catch(throwEmailTaken);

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
      })
      .catch(throwEmailTaken);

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

  /** Notes that this session has just proved the account's current number. */
  async confirmSessionPhone(tokenHash: Buffer): Promise<void> {
    await this.database
      .update(sessions)
      .set({ phoneConfirmedAt: new Date() })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
  }

  async isSessionPhoneConfirmed(tokenHash: Buffer, since: Date): Promise<boolean> {
    const rows = await this.database
      .select({ id: sessions.id })
      .from(sessions)
      .where(confirmedSession(tokenHash, since))
      .limit(1);
    return rows.length > 0;
  }

  /** Spends the proof, inside the change's transaction. False when there is none left. */
  async spendSessionPhoneConfirmation(tx: Executor, tokenHash: Buffer, since: Date): Promise<boolean> {
    const rows = await tx
      .update(sessions)
      .set({ phoneConfirmedAt: null })
      .where(confirmedSession(tokenHash, since))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  /**
   * Moves an account to a new sign-in number and ends its other sessions, all
   * or nothing. `alsoInTransaction` sees the account as it is under its row
   * lock, and throws to refuse. Push devices are not tied to sessions, so they
   * are left.
   */
  async changePhone(
    userId: string,
    { phone, keepTokenHash }: { phone: string; keepTokenHash: Buffer },
    alsoInTransaction: (tx: Executor, account: LockedAccount) => Promise<void>,
  ): Promise<void> {
    await this.database.transaction(async (tx) => {
      const [row] = await tx
        .select({
          phone: users.phone,
          role: users.role,
          disabledAt: users.disabledAt,
          blockedAt: users.blockedAt,
          blockedReason: users.blockedReason,
        })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!row) throw new Error('The account changing its number has no row');
      // A statement of its own, so a role granted while we waited for the lock is seen.
      const roles = await tx
        .select({ staffRole: staffRoles.staffRole })
        .from(staffRoles)
        .where(eq(staffRoles.userId, userId));
      await alsoInTransaction(tx, { ...row, staffRoles: roles.map((r) => r.staffRole as StaffRole) });

      const now = new Date();
      await tx
        .update(users)
        .set({ phone, phoneVerifiedAt: now, updatedAt: now })
        .where(eq(users.id, userId))
        .catch((error: unknown) => {
          throw phoneUpdateError(error);
        });
      await this.revokeOtherSessions(userId, keepTokenHash, tx);
    });
  }

  /**
   * The number changes this account made in the last `days`, from the audit
   * trail. Raw SQL, as for the shared-numbers count in requirements: the trail
   * is admin's, and this has to run inside the change's own transaction.
   */
  async countPhoneChanges(tx: Executor, userId: string, days: number): Promise<number> {
    const result = await tx.execute(sql`
      select count(*)::int as n from audit.entries
      where actor_user_id = ${userId} and action = 'account.phone_changed'
        and created_at > now() - make_interval(days => ${days}::int)
    `);
    return (result.rows[0] as { n: number }).n;
  }

  /** No numbers: the trail refuses deletes, so one would outlive the account. */
  async recordPhoneChange(tx: Executor, userId: string): Promise<void> {
    await tx.execute(sql`
      insert into audit.entries (actor_user_id, action, subject_type, subject_id)
      values (${userId}, 'account.phone_changed', 'user', ${userId})
    `);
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

      const storageKeys = [...[...sellerDocs, ...agentDocs].map((doc) => doc.key), ...moduleKeys];
      // With the rows, so a file storage fails to delete afterwards is still known.
      await queueFileDeletion(tx, storageKeys);
      return { storageKeys };
    });
  }
}
