import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import { queueFileDeletion } from '../../files/file-deletions.js';
import type { Executor } from '../../notifications/notifications.repository.js';
import { professionalProfiles } from '../professionals/professionals.schema.js';
import { providerVerificationChecks as checks, providers } from '../trades.schema.js';
import { isProviderVerified, type CheckKind } from './verification-rules.js';

export type CheckRow = typeof checks.$inferSelect;

/** SQL for a business's verification checks. Callers own the transaction and the lock. */
export class VerificationRepository {
  constructor(private readonly db: Executor) {}

  list(providerId: string) {
    return this.db
      .select()
      .from(checks)
      .where(eq(checks.providerId, providerId))
      .orderBy(asc(checks.uploadedAt));
  }

  async find(providerId: string, kind: CheckKind) {
    return (
      await this.db
        .select()
        .from(checks)
        .where(and(eq(checks.providerId, providerId), eq(checks.kind, kind)))
    )[0];
  }

  /**
   * Sends a check, or replaces what was there. A new file is looked at again
   * before it counts, so the decision on the old one goes with it.
   */
  async put(input: {
    providerId: string;
    kind: CheckKind;
    /** Plain for every kind but identity, whose PAN comes sealed instead. */
    reference: string | null;
    referenceEnc: string | null;
    referenceLast4: string | null;
    storageKey: string;
    fileName: string;
  }): Promise<{ check: CheckRow; replacedKey: string | null }> {
    const before = await this.find(input.providerId, input.kind);
    const [check] = await this.db
      .insert(checks)
      .values(input)
      .onConflictDoUpdate({
        target: [checks.providerId, checks.kind],
        set: {
          reference: input.reference,
          referenceEnc: input.referenceEnc,
          referenceLast4: input.referenceLast4,
          storageKey: input.storageKey,
          fileName: input.fileName,
          status: 'pending',
          reviewerNote: null,
          reviewedBy: null,
          reviewedAt: null,
          uploadedAt: sql`now()`,
        },
      })
      .returning();
    await queueFileDeletion(this.db, [before?.storageKey ?? null]);
    return { check: check!, replacedKey: before?.storageKey ?? null };
  }

  /** Undefined when nothing was sent for this check, or a newer file was sent since. */
  async decide(
    providerId: string,
    kind: CheckKind,
    decision: {
      status: 'approved' | 'rejected';
      note: string | null;
      adminId: string;
      /** The upload the admin looked at; a file sent since isn't touched. */
      uploadedAt: Date;
    },
  ) {
    return (
      await this.db
        .update(checks)
        .set({
          status: decision.status,
          reviewerNote: decision.note,
          reviewedBy: decision.adminId,
          reviewedAt: sql`now()`,
        })
        .where(
          and(
            eq(checks.providerId, providerId),
            eq(checks.kind, kind),
            // Sent to clients to the millisecond; Postgres keeps microseconds.
            sql`date_trunc('milliseconds', ${checks.uploadedAt}) = ${decision.uploadedAt.toISOString()}`,
          ),
        )
        .returning()
    )[0];
  }

  /** Works the badge out again from the approved checks, and stores it. */
  async refreshBadge(providerId: string): Promise<void> {
    const [business] = await this.db
      .select({ category: providers.category, expertTypes: professionalProfiles.expertTypes })
      .from(providers)
      .leftJoin(professionalProfiles, eq(professionalProfiles.providerId, providers.id))
      .where(eq(providers.id, providerId));
    if (!business) return;
    const approved = await this.db
      .select({ kind: checks.kind })
      .from(checks)
      .where(and(eq(checks.providerId, providerId), eq(checks.status, 'approved')));
    const isVerified = isProviderVerified(
      business.category,
      business.expertTypes ?? [],
      approved.map((row) => row.kind as CheckKind),
    );
    await this.db.update(providers).set({ isVerified }).where(eq(providers.id, providerId));
  }

  /**
   * Account erasure: the checks go, with the badge they earned, and their
   * files' keys come back for identity to remove after commit.
   */
  async erase(providerIds: string[]): Promise<string[]> {
    if (!providerIds.length) return [];
    const files = await this.db
      .delete(checks)
      .where(inArray(checks.providerId, providerIds))
      .returning({ key: checks.storageKey });
    await this.db
      .update(providers)
      .set({ isVerified: false })
      .where(inArray(providers.id, providerIds));
    return files.map((file) => file.key);
  }
}
