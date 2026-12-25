import { and, eq, inArray, notInArray, or, sql, type SQL } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import {
  jobMeetings,
  jobMessages,
  professionalPortfolio,
  providerEnquiries,
} from './professionals/professionals.schema.js';
import { portfolioImageKey } from './professionals/portfolio-image.js';
import { providerInterests, providerReports, providers } from './trades.schema.js';
import {
  requestRecipients,
  serviceAttachments,
  serviceEvents,
  serviceJobs,
  serviceMessages,
  serviceQuotes,
  serviceRequests,
  serviceReviews,
  serviceSlots,
} from './work/services.schema.js';
import { VerificationRepository } from './verification/verification.repository.js';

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
 * Erases what the person wrote or sent in services, on both sides, and
 * returns the storage keys of their attached files for removal after commit.
 *
 * As a customer: request briefs and addresses, job addresses and the
 * consultation notes at the end of a job's scope (the `Mode:` line stays,
 * rebooking and meetings match on it), review text (the star rating stays),
 * and the reasons they gave for a cancellation or dispute. Whole threads go,
 * the business's replies included, as do their jobs' messages and meeting
 * links. As a business: the threads, job messages, meeting links and proposed
 * scope changes of their businesses.
 */
/**
 * The customer's notes at the end of a consultation booking's scope, matched
 * after the Mode line the server writes (services.service.ts), so text the
 * business wrote, which may hold a "Notes:" line of its own, is never cut.
 */
const CONSULTATION_NOTES = '(\nMode: (?:video|chat|site_visit))\nNotes: .*$';

async function eraseServicesData(
  tx: Executor,
  userId: string,
  phone: string,
  providerIds: string[],
): Promise<string[]> {
  const ownRequests = tx
    .select({ id: serviceRequests.id })
    .from(serviceRequests)
    .where(eq(serviceRequests.customerId, userId));
  const ofTheirBusinesses = (
    column: typeof serviceJobs.providerId | typeof serviceMessages.providerId,
  ) => (providerIds.length ? [inArray(column, providerIds)] : []);
  const theirJobs = tx
    .select({ id: serviceJobs.id })
    .from(serviceJobs)
    .where(or(eq(serviceJobs.customerId, userId), ...ofTheirBusinesses(serviceJobs.providerId)));
  const ownJobs = tx
    .select({ id: serviceJobs.id })
    .from(serviceJobs)
    .where(eq(serviceJobs.customerId, userId));

  await tx
    .update(serviceRequests)
    .set({ brief: '', address: '' })
    .where(eq(serviceRequests.customerId, userId));
  await tx
    .update(serviceJobs)
    .set({ address: '', scope: sql`regexp_replace(${serviceJobs.scope}, ${CONSULTATION_NOTES}, '\\1')` })
    .where(eq(serviceJobs.customerId, userId));
  await tx
    .update(serviceJobs)
    .set({ pendingScope: null })
    .where(inArray(serviceJobs.id, theirJobs));
  await tx.update(serviceEvents).set({ detail: '' }).where(eq(serviceEvents.actorId, userId));
  await tx.update(serviceReviews).set({ body: '' }).where(inArray(serviceReviews.jobId, ownJobs));

  await tx
    .delete(serviceMessages)
    .where(
      or(
        eq(serviceMessages.senderId, userId),
        inArray(serviceMessages.requestId, ownRequests),
        ...ofTheirBusinesses(serviceMessages.providerId),
      ),
    );
  await tx
    .delete(jobMessages)
    .where(or(eq(jobMessages.senderId, userId), inArray(jobMessages.jobId, theirJobs)));
  await tx.delete(jobMeetings).where(inArray(jobMeetings.jobId, theirJobs));

  await tx.delete(providerEnquiries).where(inArray(providerEnquiries.phone, enquiryPhones(phone)));

  const files = await tx
    .delete(serviceAttachments)
    .where(inArray(serviceAttachments.requestId, ownRequests))
    .returning({ key: serviceAttachments.storageKey });
  return files.map((file) => file.key);
}

/** Enquiry phones are stored without +91 (professionals.service.ts). */
const enquiryPhones = (phone: string) => [phone, phone.replace(/^\+91/, '')];

/**
 * Trades' part of changing a number. An "I'm interested" registration has
 * nothing but its number to say whose it is, so it moves with the account. One
 * number holds one: where the new number already has its own, the older goes.
 */
export async function moveProviderEnquiry(tx: Executor, from: string, to: string): Promise<void> {
  const [newer] = await tx
    .select({ id: providerEnquiries.id })
    .from(providerEnquiries)
    .where(inArray(providerEnquiries.phone, enquiryPhones(to)))
    .limit(1);
  const older = inArray(providerEnquiries.phone, enquiryPhones(from));
  if (newer) await tx.delete(providerEnquiries).where(older);
  else await tx.update(providerEnquiries).set({ phone: to.replace(/^\+91/, '') }).where(older);
}

/**
 * Trades' part of deleting an account, run inside identity's transaction.
 *
 * The "I'm interested" requests and the reports they sent go. Businesses they
 * listed come down, archived rather than deleted, because leads and service
 * jobs point at them; their portfolios go, images included. Their unfinished service work is closed on both sides:
 * as a customer, their open requests are withdrawn and their jobs cancelled;
 * as a business, their quotes are withdrawn and their customers' jobs
 * cancelled. Finished jobs stay as the record of the work. Each person on the
 * other side is told once. What they wrote or sent is then erased (see
 * eraseServicesData), and the storage keys of their attached files returned
 * for identity to remove after commit.
 *
 * Safe to run twice: closed work is not closed again, the notices carry one
 * dedupe key per erased person and recipient, and a second run finds no files
 * left to return. After a backup restore the script passes a notifier that
 * sends nothing.
 */
export async function eraseTradesAccount(
  tx: Executor,
  userId: string,
  phone: string,
  notifier: ErasureNotifier,
): Promise<string[]> {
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

  // The evidence behind their Verified badges goes too: PAN and GST files.
  const checkFiles = await new VerificationRepository(tx).erase(owned.map((p) => p.id));
  const portfolio = await tx
    .delete(professionalPortfolio)
    .where(
      inArray(
        professionalPortfolio.providerId,
        owned.map((p) => p.id),
      ),
    )
    .returning({ id: professionalPortfolio.id, imageUrl: professionalPortfolio.imageUrl });
  return [
    ...checkFiles,
    ...portfolio.flatMap((item) => portfolioImageKey(item.imageUrl, item.id) ?? []),
    ...(await eraseServicesData(
      tx,
      userId,
      phone,
      owned.map((p) => p.id),
    )),
  ];
}
