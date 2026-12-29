import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { OpenReportRow, ReportOutcome, SubjectReportsStore } from '../reports/subject-reports.js';
import { productReports, skus } from './catalogue.schema.js';

/** Reports on catalogue products, and closing them. A product has no owner to protect from himself. */
export class ProductReportsRepository implements SubjectReportsStore {
  constructor(private readonly database: NodePgDatabase) {}

  async report(input: Parameters<SubjectReportsStore['report']>[0]): Promise<ReportOutcome> {
    const [product] = await this.database
      .select({ id: skus.id })
      .from(skus)
      .where(and(eq(skus.skuCode, input.code), eq(skus.isActive, true)))
      .limit(1);
    if (!product) return 'not_found';

    const inserted = await this.database
      .insert(productReports)
      .values({ skuId: product.id, reporterUserId: input.reporterUserId, reason: input.reason, note: input.note })
      // The partial unique index: one open report per person per product.
      .onConflictDoNothing()
      .returning({ id: productReports.id });
    return inserted.length === 0 ? 'already_reported' : 'received';
  }

  async listOpen(): Promise<OpenReportRow[]> {
    return this.database
      .select({
        subjectId: skus.id,
        code: skus.skuCode,
        name: skus.name,
        reason: productReports.reason,
        note: productReports.note,
        createdAt: productReports.createdAt,
      })
      .from(productReports)
      .innerJoin(skus, eq(skus.id, productReports.skuId))
      .where(isNull(productReports.resolvedAt))
      .orderBy(asc(productReports.createdAt))
      // A working maximum: closing reports brings the next ones in.
      .limit(1000);
  }

  async resolve(input: Parameters<SubjectReportsStore['resolve']>[0]): Promise<number> {
    return this.database.transaction(async (tx) => {
      const closed = await tx
        .update(productReports)
        .set({ resolvedAt: new Date(), resolvedBy: input.resolvedBy, resolution: input.resolution })
        .where(and(eq(productReports.skuId, input.subjectId), isNull(productReports.resolvedAt)))
        .returning({ id: productReports.id });
      if (closed.length > 0 && input.takeDownReason !== null) {
        await tx.update(skus).set({ isActive: false, updatedAt: new Date() }).where(eq(skus.id, input.subjectId));
      }
      return closed.length;
    });
  }
}
