import { and, eq, inArray, ne, or } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { contactReveals, enquiries, leadReports } from './reveals.schema.js';

/**
 * Reveals' part of deleting an account, run inside identity's transaction.
 *
 * Both directions:
 * - As a buyer: their reveals stop being shared, so their name and number
 *   leave every owner's lead list (the rows stay, so the owner's counts and
 *   notes do not change). Their written enquiries are deleted outright: the
 *   message is theirs and there is no way to show it without them.
 * - As an owner: every number other people were given for their listings and
 *   businesses is deleted. That number was their phone, and a history entry
 *   for a listing that is gone, with no number, is of no use to anyone.
 * - Lead reports they made, and those about their reveals (the rows stay, so
 *   nothing cascades). Reports about their enquiries go with the enquiries.
 * - As someone else's second number: a listing may have named their phone as
 *   its second contact; every copy disclosed that way is blanked.
 *
 * `phone` is the account's real number, read before identity anonymises it.
 * Safe to run twice.
 */
export async function eraseRevealsAccount(tx: Executor, userId: string, phone: string): Promise<void> {
  await tx
    .update(contactReveals)
    .set({ sharedWithOwner: false })
    .where(and(eq(contactReveals.userId, userId), eq(contactReveals.sharedWithOwner, true)));

  await tx.delete(enquiries).where(eq(enquiries.userId, userId));

  const theirReveals = tx.select({ id: contactReveals.id }).from(contactReveals).where(eq(contactReveals.userId, userId));
  await tx
    .delete(leadReports)
    .where(or(eq(leadReports.reporterUserId, userId), inArray(leadReports.revealId, theirReveals)));

  await tx
    .delete(contactReveals)
    .where(and(eq(contactReveals.phone, phone), ne(contactReveals.userId, userId)));

  await tx.update(contactReveals).set({ secondaryPhone: null }).where(eq(contactReveals.secondaryPhone, phone));
}

/**
 * Reveals' part of changing a number: what was disclosed for this account's
 * subjects was its own number, so it moves with the account. Run while the
 * account still holds `from`, so no other account's number can match. Second
 * numbers were typed by a lister and are left as typed.
 */
export async function moveRevealedPhone(tx: Executor, from: string, to: string): Promise<void> {
  await tx.update(contactReveals).set({ phone: to }).where(eq(contactReveals.phone, from));
}
