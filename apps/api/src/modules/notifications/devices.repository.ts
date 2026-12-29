import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { users } from '../identity/identity.schema.js';
import { devices } from './notifications.schema.js';

export type DevicePlatform = 'android' | 'ios';

/** So one account can't register thousands of tokens for the push sender to send to. */
export const MAX_DEVICES_PER_USER = 10;

/**
 * A failed query's error carries its parameters, the token among them, and
 * the error handler logs what it is given. Keep the SQLSTATE, which the
 * handler reads to answer 503, and the driver's message; drop the rest.
 */
export function withoutParameters(error: unknown): Error {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  const code = cause instanceof Error && 'code' in cause && typeof cause.code === 'string' ? cause.code : undefined;
  const message = cause instanceof Error ? cause.message : 'unknown error';
  return Object.assign(new Error(`A push device query failed: ${message}`), code ? { code } : {});
}

/**
 * The phones an account receives push on. A token belongs to at most one
 * account (it is the primary key), and every query here is scoped to the
 * caller, so a token held by someone else is never touched by them.
 */
export class DevicesRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Stores the token for this account, moving it here if another account held
   * it (the phone changed hands), then keeps only the account's most recently
   * seen phones. The phone just registered always stays.
   *
   * The account's row is share-locked first, as order placement does.
   * Deletion locks it for update and keeps the row (disabled), so the foreign
   * key alone would let a registration land after deletion swept the devices.
   * Here it either lands first and is swept, or waits and registers nothing.
   */
  async register(userId: string, token: string, platform: DevicePlatform): Promise<void> {
    await this.database.transaction(async (tx) => {
      const [live] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.disabledAt)))
        .for('share');
      if (!live) return;
      // Two registrations for one account at once would each keep ten and leave eleven.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`devices:${userId}`}, 0))`);
      await tx
        .insert(devices)
        .values({ token, userId, platform })
        .onConflictDoUpdate({
          target: devices.token,
          set: { userId, platform, lastSeenAt: sql`now()` },
        });
      await tx.execute(sql`
        delete from ${devices}
        where ${devices.userId} = ${userId}
          and ${devices.token} not in (
            select ${devices.token} from ${devices}
            where ${devices.userId} = ${userId}
            order by (${devices.token} = ${token}) desc, ${devices.lastSeenAt} desc, ${devices.createdAt} desc
            limit ${MAX_DEVICES_PER_USER}
          )
      `);
    }).catch((error: unknown) => {
      throw withoutParameters(error);
    });
  }

  /** Every phone of the account stops getting push until it registers again. */
  async removeAll(userId: string): Promise<void> {
    await this.database
      .delete(devices)
      .where(eq(devices.userId, userId))
      .catch((error: unknown) => {
        throw withoutParameters(error);
      });
  }

  /** Only the caller's own token: someone else's, or an unknown one, is left as it is. */
  async remove(userId: string, token: string): Promise<void> {
    await this.database
      .delete(devices)
      .where(and(eq(devices.token, token), eq(devices.userId, userId)))
      .catch((error: unknown) => {
        throw withoutParameters(error);
      });
  }
}
