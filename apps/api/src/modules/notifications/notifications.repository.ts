import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { notifications, type NotificationKind } from './notifications.schema.js';

/**
 * The database, or a transaction on it.
 *
 * `record` takes whichever the caller is holding, because the point is to
 * write inside *their* transaction — the one that delivers the order or
 * approves the application — so the two commit or roll back together.
 */
export type Executor =
  | NodePgDatabase
  | Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

export interface NewNotification {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string | null;
  dedupeKey: string | null;
}

export class NotificationsRepository {
  /**
   * One row, or nothing when this event was already recorded.
   *
   * `on conflict do nothing` on the dedupe key is what makes a duplicate
   * payment webhook a no-op instead of a second "Order confirmed". A null key
   * never conflicts, which is right for events that legitimately repeat.
   */
  async insert(executor: Executor, row: NewNotification): Promise<string | null> {
    const [inserted] = await executor
      .insert(notifications)
      .values(row)
      .onConflictDoNothing({ target: notifications.dedupeKey })
      .returning({ id: notifications.id });

    return inserted?.id ?? null;
  }

  /** Many rows in one statement; the same dedupe rule as `insert`. */
  async insertMany(executor: Executor, rows: NewNotification[]): Promise<void> {
    if (rows.length === 0) return;
    await executor.insert(notifications).values(rows).onConflictDoNothing({ target: notifications.dedupeKey });
  }

}
