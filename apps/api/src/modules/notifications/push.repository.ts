import { and, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { withoutParameters } from './devices.repository.js';
import { devices, notifications } from './notifications.schema.js';

/** Three tries, then it is failed. */
export const MAX_PUSH_ATTEMPTS = 3;

export interface ClaimedPush {
  id: string;
  userId: string;
  title: string;
  body: string;
  link: string | null;
  attempts: number;
}

export type PushOutcome = 'sent' | 'no_device' | 'pending' | 'failed';

function rethrowWithoutParameters(error: unknown): never {
  throw withoutParameters(error);
}

/**
 * The push outbox: the notifications table is the queue. Every method is one
 * statement, so several API replicas can sweep at once. A failed query's
 * error carries its parameters, tokens among them, and the sweeper logs it,
 * so each method drops them.
 */
export class PushRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Gives up on what is too late to be useful: anything not sent within the
   * hour ("Your order is on the way" four hours after delivery is worse than
   * nothing), and a third attempt whose sender died mid-send. On the first
   * production run this fails the whole old backlog, so it is never sent.
   * A `sending` row is only given up on once its lease has run out: a sender
   * still at work finishes it, and its push may well have gone.
   */
  async expireStale(): Promise<number> {
    const result = await this.database
      .execute(
        sql`
      update ${notifications}
         set push_status = 'failed', updated_at = now()
       where (push_status = 'pending' and created_at <= now() - interval '1 hour')
          or (push_status = 'sending' and updated_at < now() - interval '2 minutes'
              and (created_at <= now() - interval '1 hour' or push_attempts >= ${MAX_PUSH_ATTEMPTS}))
    `,
      )
      .catch(rethrowWithoutParameters);
    return result.rowCount ?? 0;
  }

  /**
   * How long the oldest unsent row still worth sending has waited, in seconds;
   * 0 when nothing is waiting. Rows over an hour old are `expireStale`'s.
   */
  async oldestWaitingSeconds(): Promise<number> {
    const result = await this.database
      .execute<{ seconds: number }>(
        sql`
      select coalesce(extract(epoch from now() - min(created_at)), 0)::int as seconds
        from ${notifications}
       where created_at > now() - interval '1 hour' and push_status in ('pending', 'sending')
    `,
      )
      .catch(rethrowWithoutParameters);
    return Number(result.rows[0]?.seconds ?? 0);
  }

  /**
   * Takes up to `limit` rows to send, in one statement: rows another replica
   * holds are skipped, never taken twice. A retry waits a minute, so a short
   * Expo outage does not use up every attempt; a `sending` row untouched for
   * two minutes is a lease whose sender died, and is taken again.
   */
  async claim(limit: number): Promise<ClaimedPush[]> {
    const result = await this.database
      .execute<{
        id: string;
        user_id: string;
        title: string;
        body: string;
        link: string | null;
        push_attempts: number;
      }>(
        sql`
      update ${notifications}
         set push_status = 'sending', push_attempts = push_attempts + 1, updated_at = now()
       where id in (
         select id from ${notifications}
          where created_at > now() - interval '1 hour'
            and push_attempts < ${MAX_PUSH_ATTEMPTS}
            and ((push_status = 'pending' and (push_attempts = 0 or updated_at < now() - interval '1 minute'))
              or (push_status = 'sending' and updated_at < now() - interval '2 minutes'))
          order by created_at
          limit ${limit}
          for update skip locked)
      returning id, user_id, title, body, link, push_attempts
    `,
      )
      .catch(rethrowWithoutParameters);
    return result.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      title: row.title,
      body: row.body,
      link: row.link,
      attempts: Number(row.push_attempts),
    }));
  }

  /** Every phone of every account in the batch, in one query. */
  async devicesFor(userIds: string[]): Promise<{ userId: string; token: string }[]> {
    if (userIds.length === 0) return [];
    return this.database
      .select({ userId: devices.userId, token: devices.token })
      .from(devices)
      .where(inArray(devices.userId, userIds))
      .catch(rethrowWithoutParameters);
  }

  /**
   * Records how a claimed row ended. Only while this sweep still holds it: if
   * its lease expired and another replica took it, that one decides.
   */
  async finish(id: string, attempts: number, status: PushOutcome): Promise<void> {
    await this.database
      .update(notifications)
      .set({ pushStatus: status, updatedAt: sql`now()` })
      .where(
        and(
          eq(notifications.id, id),
          eq(notifications.pushStatus, 'sending'),
          eq(notifications.pushAttempts, attempts),
        ),
      )
      .catch(rethrowWithoutParameters);
  }

  /** Phones Expo says no longer exist: the app was uninstalled. */
  async deleteDevices(tokens: string[]): Promise<void> {
    if (tokens.length === 0) return;
    await this.database
      .delete(devices)
      .where(inArray(devices.token, tokens))
      .catch(rethrowWithoutParameters);
  }
}
