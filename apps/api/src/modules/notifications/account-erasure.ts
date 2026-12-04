import { eq } from 'drizzle-orm';

import type { Executor } from './notifications.repository.js';
import { devices, notifications } from './notifications.schema.js';

/**
 * Notifications' part of deleting an account: the inbox and every push token,
 * so a phone that is sold or kept never receives another message for this
 * account. Safe to run twice.
 */
export async function eraseNotificationsAccount(tx: Executor, userId: string): Promise<void> {
  await tx.delete(notifications).where(eq(notifications.userId, userId));
  await tx.delete(devices).where(eq(devices.userId, userId));
}
