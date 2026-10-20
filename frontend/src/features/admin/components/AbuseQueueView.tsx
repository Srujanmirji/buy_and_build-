import { ReportedListingsQueue } from './ReportedListingsQueue';

/**
 * Buyer reports on property listings are the only abuse reports anyone can
 * file today, so this is the same queue the Listings tab leads with. There is
 * no way yet to report a user, a seller or a material.
 */
export function AbuseQueueView() {
  return (
    <div className="space-y-6" data-testid="abuse-queue">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Abuse Queue
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Buyers can report a property listing. Reports about users, sellers and materials are
          not collected yet.
        </p>
      </div>

      <ReportedListingsQueue />
    </div>
  );
}
