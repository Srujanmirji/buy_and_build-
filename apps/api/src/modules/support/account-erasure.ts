import { eq } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { tickets } from './support.schema.js';

/** What a ticket's contact details become; the email check needs an @. */
const ERASED_NAME = 'Deleted account';
const ERASED_EMAIL = 'deleted@invalid';

/**
 * Support's part of deleting an account. Tickets stay, so the history of what
 * was asked and answered is not lost, but nothing on them names the person:
 * contact details are replaced and the link to the account is cut. Safe to run
 * twice: the second run finds no ticket still linked.
 */
export async function eraseSupportAccount(tx: Executor, userId: string): Promise<void> {
  await tx
    .update(tickets)
    .set({ userId: null, name: ERASED_NAME, email: ERASED_EMAIL, phone: null })
    .where(eq(tickets.userId, userId));
}
