import { ReportedListingsQueue } from './ReportedListingsQueue';
import { ReportedPagesQueue } from './ReportedPagesQueue';

/**
 * Every abuse report anyone can file: listings, projects, builders, materials,
 * service businesses, buyer requirements, responses and leads.
 * Blocks between people are not reports and never appear here.
 */
export function AbuseQueueView({ onDecided }: { onDecided?: () => void }) {
  return (
    <div className="space-y-6" data-testid="abuse-queue">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Abuse Queue
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          People can report a property listing, a project, a builder, a material, a service
          business, a buyer requirement, a response to one or a lead. Reports about a seller arrive
          as reports on the material, with a note.
        </p>
      </div>

      <ReportedListingsQueue onDecided={onDecided} />
      <ReportedPagesQueue onDecided={onDecided} />
    </div>
  );
}
