import { eq } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { users } from './identity.schema.js';

/**
 * Locks the account's row for the rest of the caller's transaction, and says
 * whether the account is still active.
 *
 * Account deletion locks the same row (FOR UPDATE) before it erases anything,
 * so another module's write made under this lock either commits first, and is
 * then erased with the rest, or waits for the deletion and finds the account
 * gone. Without it, a request that started before the deletion could write
 * personal data back after it.
 */
export async function lockActiveAccount(executor: Executor, userId: string): Promise<boolean> {
  const [user] = await executor
    .select({ disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .for('share')
    .limit(1);
  return user !== undefined && user.disabledAt === null;
}

/** Whether the account is still active, for a read: takes no lock, so it never waits. */
export async function isActiveAccount(executor: Executor, userId: string): Promise<boolean> {
  const [user] = await executor
    .select({ disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user !== undefined && user.disabledAt === null;
}
