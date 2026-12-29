import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sellerReports, sellers, users } from '../identity/identity.schema.js';
import type {
  OpenReportRow,
  ReportOutcome,
  SubjectReportsStore,
} from '../reports/subject-reports.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reports on shops, and closing them. Only a shop that is trading can be reported. */
export class SellerReportsRepository implements SubjectReportsStore {
  constructor(private readonly database: NodePgDatabase) {}

  async report(input: Parameters<SubjectReportsStore['report']>[0]): Promise<ReportOutcome> {
    // A badly formed id is a shop that does not exist, not a database error.
    if (!UUID.test(input.code)) return 'not_found';
    const [seller] = await this.database
      .select({ id: sellers.id, ownerUserId: sellers.userId })
      .from(sellers)
      .innerJoin(users, eq(users.id, sellers.userId))
      .where(
        and(eq(sellers.id, input.code), eq(sellers.status, 'active'), isNull(users.disabledAt)),
      )
      .limit(1);
    if (!seller) return 'not_found';
    if (seller.ownerUserId === input.reporterUserId) return 'own_page';

    const inserted = await this.database
      .insert(sellerReports)
      .values({
        sellerId: seller.id,
        reporterUserId: input.reporterUserId,
        reason: input.reason,
        note: input.note,
      })
      // The partial unique index: one open report per person per shop.
      .onConflictDoNothing()
      .returning({ id: sellerReports.id });
    return inserted.length === 0 ? 'already_reported' : 'received';
  }

  async listOpen(): Promise<OpenReportRow[]> {
    return (
      this.database
        .select({
          subjectId: sellers.id,
          // A shop has no code of its own: its page is found by its id.
          code: sellers.id,
          name: sellers.businessName,
          reason: sellerReports.reason,
          note: sellerReports.note,
          createdAt: sellerReports.createdAt,
        })
        .from(sellerReports)
        .innerJoin(sellers, eq(sellers.id, sellerReports.sellerId))
        .where(isNull(sellerReports.resolvedAt))
        .orderBy(asc(sellerReports.createdAt))
        // A working maximum: closing reports brings the next ones in.
        .limit(1000)
    );
  }

  /** A take-down suspends the seller, the same as `SellerRepository.setStatus`. */
  async resolve(input: Parameters<SubjectReportsStore['resolve']>[0]): Promise<number> {
    return this.database.transaction(async (tx) => {
      const now = new Date();
      const closed = await tx
        .update(sellerReports)
        .set({ resolvedAt: now, resolvedBy: input.resolvedBy, resolution: input.resolution })
        .where(and(eq(sellerReports.sellerId, input.subjectId), isNull(sellerReports.resolvedAt)))
        .returning({ id: sellerReports.id });
      if (closed.length > 0 && input.takeDownReason !== null) {
        await tx
          .update(sellers)
          .set({ status: 'suspended', updatedAt: now })
          .where(eq(sellers.id, input.subjectId));
      }
      return closed.length;
    });
  }
}
