import { and, eq, inArray, notInArray, sql, type SQL } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { providerInterests, providerReports, providers } from './trades.schema.js';
import {
  requestRecipients,
  serviceJobs,
  serviceQuotes,
  serviceRequests,
  serviceSlots,
} from './work/services.schema.js';

/** A job in one of these is over; anything else is still live work. */
const FINISHED_JOB = ['completed', 'cancelled', 'rejected'];

export type ErasureNotifier = Pick<NotificationsService, 'record'>;

/**
 * Cancels unfinished jobs matching `where` and gives back the places they
 * held in package slots. A disputed job holds its place too, so it is
 * released like the rest. Returns the cancelled jobs' customers and providers.
 */
async function cancelUnfinishedJobs(tx: Executor, where: SQL) {
  const cancelled = await tx
    .update(serviceJobs)
    .set({ status: 'cancelled' })
    .where(and(where, notInArray(serviceJobs.status, FINISHED_JOB)))
    .returning({
      customerId: serviceJobs.customerId,
      providerId: serviceJobs.providerId,
      slotId: serviceJobs.slotId,
    });

  const held = new Map<string, number>();
  for (const { slotId } of cancelled) if (slotId) held.set(slotId, (held.get(slotId) ?? 0) + 1);
  for (const [slotId, count] of held) {
    // Never below zero: a count that drifted must not roll the whole deletion back.
    await tx
      .update(serviceSlots)
      .set({ reserved: sql`greatest(${serviceSlots.reserved} - ${count}, 0)` })
      .where(eq(serviceSlots.id, slotId));
  }
  return cancelled;
}

/**
 * Closes the work of businesses that are going away: their offered quotes
 * are withdrawn and their unfinished jobs cancelled. The customer's request
 * stays open, so other businesses can still quote for it. Returns the
 * customers affected, for the caller to tell in its own words.
 */
export async function closeProviderWork(tx: Executor, providerIds: string[]): Promise<string[]> {
  if (providerIds.length === 0) return [];

  const withdrawn = await tx
    .update(serviceQuotes)
    .set({ status: 'withdrawn' })
    .where(and(inArray(serviceQuotes.providerId, providerIds), eq(serviceQuotes.status, 'offered')))
    .returning({ requestId: serviceQuotes.requestId });
  const quotedFor = withdrawn.length
    ? await tx
        .select({ customerId: serviceRequests.customerId })
        .from(serviceRequests)
        .where(
          inArray(
            serviceRequests.id,
            withdrawn.map((q) => q.requestId),
          ),
        )
    : [];
  const jobs = await cancelUnfinishedJobs(tx, inArray(serviceJobs.providerId, providerIds));

  return [...new Set([...quotedFor, ...jobs].map((row) => row.customerId))];
}

/**
 * Closes the erased person's own requests and jobs as a customer: open
 * requests and the quotes on them are withdrawn, unfinished jobs cancelled.
 * Returns the businesses affected: every business invited to a withdrawn
 * request (each was told about it when it was made), and every business
 * with a cancelled job.
 */
async function closeCustomerWork(tx: Executor, userId: string): Promise<string[]> {
  const requests = await tx
    .update(serviceRequests)
    .set({ status: 'withdrawn' })
    .where(and(eq(serviceRequests.customerId, userId), eq(serviceRequests.status, 'open')))
    .returning({ id: serviceRequests.id });
  const quotes = requests.length
    ? await tx
        .update(serviceQuotes)
        .set({ status: 'withdrawn' })
        .where(
          and(
            inArray(
              serviceQuotes.requestId,
              requests.map((r) => r.id),
            ),
            eq(serviceQuotes.status, 'offered'),
          ),
        )
        .returning({ providerId: serviceQuotes.providerId })
    : [];
  const invited = requests.length
    ? await tx
        .select({ providerId: requestRecipients.providerId })
        .from(requestRecipients)
        .where(
          inArray(
            requestRecipients.requestId,
            requests.map((r) => r.id),
          ),
        )
    : [];
  const jobs = await cancelUnfinishedJobs(tx, eq(serviceJobs.customerId, userId));

  return [...new Set([...invited, ...quotes, ...jobs].map((row) => row.providerId))];
}

/**
 * Trades' part of deleting an account, run inside identity's transaction.
 *
 * The "I'm interested" requests and the reports they sent go. Businesses they
 * listed come down, archived rather than deleted, because leads and service
 * jobs point at them. Their unfinished service work is closed on both sides:
 * as a customer, their open requests are withdrawn and their jobs cancelled;
 * as a business, their quotes are withdrawn and their customers' jobs
 * cancelled. Finished jobs stay as the record of the work. Each person on the
 * other side is told once.
 *
 * Safe to run twice: closed work is not closed again, and the notices carry
 * one dedupe key per erased person and recipient. After a backup restore the
 * script passes a notifier that sends nothing.
 */
export async function eraseTradesAccount(
  tx: Executor,
  userId: string,
  notifier: ErasureNotifier,
): Promise<void> {
  await tx.delete(providerInterests).where(eq(providerInterests.userId, userId));
  await tx.delete(providerReports).where(eq(providerReports.reporterUserId, userId));

  // Locked first, so a booking or quote acceptance in flight either lands
  // before the sweep below or waits and then finds the business archived.
  const owned = await tx
    .select({ id: providers.id })
    .from(providers)
    .where(eq(providers.postedByUserId, userId))
    .for('update');
  const customers = await closeProviderWork(
    tx,
    owned.map((p) => p.id),
  );
  const businesses = await closeCustomerWork(tx, userId);
  const owners = businesses.length
    ? await tx
        .select({ userId: providers.postedByUserId })
        .from(providers)
        .where(inArray(providers.id, businesses))
    : [];

  await tx
    .update(providers)
    .set({ status: 'archived' })
    .where(and(eq(providers.postedByUserId, userId), notInArray(providers.status, ['draft', 'archived'])));

  const recipients = new Set([...customers, ...owners.map((o) => o.userId)]);
  recipients.delete(userId);
  for (const recipient of recipients) {
    await notifier.record(tx, {
      userId: recipient,
      kind: 'service_update',
      title: 'A service request or job was closed',
      body: 'The other person deleted their account. Open your service workspace for details.',
      link: '/services/workspace',
      dedupeKey: `account-erased:${userId}:${recipient}`,
    });
  }
}
