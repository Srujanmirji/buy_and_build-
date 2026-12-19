import { and, eq, inArray } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { subscriptions } from './billing.schema.js';

/**
 * Whether this person has a membership that is charging (or failing to). One never authorised charges nothing and lapses by itself, so it does not count.
 * That blocks deleting the account: the account would be anonymised while
 * Cashfree went on taking money from them every month. They cancel first
 * (one tap on the membership page), and a cancelled one no longer blocks.
 */
export async function hasLiveMembership(db: Executor, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(eq(subscriptions.userId, userId), inArray(subscriptions.status, ['active', 'on_hold'])),
    )
    .limit(1);
  return rows.length > 0;
}
