import { and, count, desc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { notifications } from './notifications.schema.js';

export interface InboxItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  createdAt: Date;
  readAt: Date | null;
}

export interface InboxPage {
  items: InboxItem[];
  hasMore: boolean;
  unreadCount: number;
}

const ITEM = {
  id: notifications.id,
  kind: notifications.kind,
  title: notifications.title,
  body: notifications.body,
  link: notifications.link,
  createdAt: notifications.createdAt,
  readAt: notifications.readAt,
};

/**
 * The reading side of the notifications table: what the inbox shows.
 *
 * Writing stays with `NotificationsRepository`, inside the caller's
 * transaction. Every query here is scoped to one user, so an id from someone
 * else's inbox reaches nothing.
 */
export class InboxRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * One page, newest first, read on `notifications_inbox_idx`. One row past
   * the page says whether there is more, without counting the whole inbox.
   * The unread count is on the partial `notifications_unread_idx`.
   */
  async page(userId: string, page: number, limit: number): Promise<InboxPage> {
    const [rows, [unread]] = await Promise.all([
      this.database
        .select(ITEM)
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(limit + 1)
        .offset((page - 1) * limit),
      this.database
        .select({ n: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
    ]);

    return { items: rows.slice(0, limit), hasMore: rows.length > limit, unreadCount: unread?.n ?? 0 };
  }

  /** Keeps the first read time: reading twice is still one read. */
  async markRead(userId: string, id: string): Promise<void> {
    await this.database
      .update(notifications)
      .set({ readAt: new Date(), updatedAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId), isNull(notifications.readAt)));
  }

  async markAllRead(userId: string): Promise<void> {
    await this.database
      .update(notifications)
      .set({ readAt: new Date(), updatedAt: new Date() })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  }
}
