import { ReportedListingsQueue } from './ReportedListingsQueue';
import { ReportedPagesQueue } from './ReportedPagesQueue';

/**
 * Every abuse report anyone can file: listings, projects and builders.
 * Blocks between people are not reports and never appear here.
 */
export function AbuseQueueView() {
  return (
    <div className="space-y-6" data-testid="abuse-queue">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Abuse Queue
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          People can report a property listing, a project or a builder. Reports about businesses,
          sellers and materials are not collected yet.
        </p>
      </div>

      <ReportedListingsQueue />
      <ReportedPagesQueue />
    </div>
  );
}
