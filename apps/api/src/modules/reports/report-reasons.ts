import { sql } from 'drizzle-orm';

/** Why someone reports a material or a business: the same three as a project. */
export const REPORT_REASONS = ['wrong_info', 'not_genuine', 'abusive'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** The reason check for a reports table. */
export const reportReasonCheck = sql.raw(`reason in (${REPORT_REASONS.map((reason) => `'${reason}'`).join(', ')})`);
