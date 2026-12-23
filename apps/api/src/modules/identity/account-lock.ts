import { eq, sql } from 'drizzle-orm';

import { UnauthorizedError } from '../../platform/http/app-error.js';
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

/** The same, refusing the write when the account is not active. */
export async function requireActiveAccount(executor: Executor, userId: string): Promise<void> {
  if (!(await lockActiveAccount(executor, userId))) {
    throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
  }
}

/**
 * The same for several accounts, in one statement and always in the same order:
 * everyone a transaction will write to or notify, a notification locking its
 * reader's account through the foreign key. Says which are still active.
 */
export async function lockActiveAccounts(
  executor: Executor,
  userIds: readonly string[],
): Promise<Set<string>> {
  const rows = await executor
    .select({ id: users.id, disabledAt: users.disabledAt })
    .from(users)
    // One array, not a parameter each: a popular listing can have thousands of savers.
    .where(sql`${users.id} = any(${sql.param([...userIds])}::uuid[])`)
    .orderBy(users.id)
    .for('share');
  return new Set(rows.filter((row) => row.disabledAt === null).map((row) => row.id));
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
