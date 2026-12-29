import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { OpenReportRow, ReportOutcome, SubjectReportsStore } from '../reports/subject-reports.js';
import { providerReports, providers } from './trades.schema.js';

/** Reports on service businesses, and closing them. Only published businesses can be reported. */
export class ProviderReportsRepository implements SubjectReportsStore {
  constructor(
    private readonly database: NodePgDatabase,
    /** Drops the cached public page of a business a take-down pauses. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}

  async report(input: Parameters<SubjectReportsStore['report']>[0]): Promise<ReportOutcome> {
    const [provider] = await this.database
      .select({ id: providers.id, ownerUserId: providers.postedByUserId })
      .from(providers)
      .where(and(eq(providers.listingCode, input.code), eq(providers.status, 'published')))
      .limit(1);
    if (!provider) return 'not_found';
    if (provider.ownerUserId === input.reporterUserId) return 'own_page';

    const inserted = await this.database
      .insert(providerReports)
      .values({ providerId: provider.id, reporterUserId: input.reporterUserId, reason: input.reason, note: input.note })
      // The partial unique index: one open report per person per business.
      .onConflictDoNothing()
      .returning({ id: providerReports.id });
    return inserted.length === 0 ? 'already_reported' : 'received';
  }

  async listOpen(): Promise<OpenReportRow[]> {
    return this.database
      .select({
        subjectId: providers.id,
        code: providers.listingCode,
        name: providers.businessName,
        reason: providerReports.reason,
        note: providerReports.note,
        createdAt: providerReports.createdAt,
      })
      .from(providerReports)
      .innerJoin(providers, eq(providers.id, providerReports.providerId))
      .where(isNull(providerReports.resolvedAt))
      .orderBy(asc(providerReports.createdAt))
      // A working maximum: closing reports brings the next ones in.
      .limit(1000);
  }

  /** A take-down pauses the business, the same as pausing it in the provider review, and keeps its verified mark. */
  async resolve(input: Parameters<SubjectReportsStore['resolve']>[0]): Promise<number> {
    let pausedCode: string | undefined;
    const count = await this.database.transaction(async (tx) => {
      const now = new Date();
      const closed = await tx
        .update(providerReports)
        .set({ resolvedAt: now, resolvedBy: input.resolvedBy, resolution: input.resolution })
        .where(and(eq(providerReports.providerId, input.subjectId), isNull(providerReports.resolvedAt)))
        .returning({ id: providerReports.id });
      if (closed.length > 0 && input.takeDownReason !== null) {
        const [paused] = await tx
          .update(providers)
          .set({
            status: 'paused',
            reviewerFeedback: input.takeDownReason,
            reviewedBy: input.resolvedBy,
            // The database's clock, as owner edits use, so "edited since review" holds.
            reviewedAt: sql`now()`,
          })
          // An unlisted business stays unlisted: paused, it could be sent back for review.
          .where(and(eq(providers.id, input.subjectId), ne(providers.status, 'archived')))
          .returning({ listingCode: providers.listingCode });
        pausedCode = paused?.listingCode;
      }
      return closed.length;
    });
    // After the commit, so a read in between cannot store the old page again.
    if (pausedCode) await this.forgetPublic?.(pausedCode);
    return count;
  }
}
