import { useCallback, useEffect, useState } from 'react';
import type { ReportedListingSummary } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchReportedListings, resolveListingReports } from '../../../shared/api/listings.api';

const REASON_LABELS: Record<keyof ReportedListingSummary['reasons'], string> = {
  listed_by_broker: 'Listed by a broker',
  sold_or_rented: 'Sold or rented',
  wrong_info: 'Wrong details',
  not_genuine: 'Fake or fraud',
  abusive: 'Abusive or spam',
};

/**
 * Listings buyers have reported.
 *
 * Three reports from different people hide a listing on their own; this is
 * where someone decides whether that was right. Dismissing puts it back in
 * search, taking down rejects it with a reason the poster reads. Who
 * reported is never shown here either — only how many, why, and their notes.
 */
export function ReportedListingsQueue() {
  const [items, setItems] = useState<ReportedListingSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      setItems(await fetchReportedListings());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load reported listings.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (
    item: ReportedListingSummary,
    decision: 'dismiss' | 'take_down',
    reviewerFeedback?: string,
  ) => {
    setBusyId(item.listingId);
    setNotice(null);
    try {
      await resolveListingReports(item.listingId, { decision, reviewerFeedback });
      setNotice(
        decision === 'take_down'
          ? `${item.listingCode} taken down. The poster has been told why.`
          : item.isHidden
            ? `${item.listingCode} is back in search, and the poster has been told.`
            : `Reports on ${item.listingCode} dismissed. It stays live.`,
      );
      setItems((prev) => prev.filter((entry) => entry.listingId !== item.listingId));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not resolve these reports.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTakeDown = (item: ReportedListingSummary) => {
    const reason = window.prompt(
      'Why is this listing being taken down? The poster will see this.',
    );
    if (!reason?.trim()) return;
    void resolve(item, 'take_down', reason.trim());
  };

  if (isLoading) {
    return (
      <div role="status" className="py-8 text-center text-sm font-bold text-slate-500">
        Loading reported listings…
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
      >
        {loadError}
      </div>
    );
  }

  return (
    <section className="space-y-4" data-testid="reported-listings" aria-labelledby="reported-heading">
      <div>
        <h2 id="reported-heading" className="font-heading font-black text-lg text-slate-900">
          Reported listings
        </h2>
        <p className="text-xs text-slate-500 font-semibold mt-0.5">
          {items.length === 0
            ? 'Nothing reported.'
            : `${items.length} with open reports · three reports from different people hide a listing until it is checked`}
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold"
        >
          {notice}
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.listingId}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-start justify-between gap-4"
            >
              <div className="min-w-0 grow">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {item.listingCode}
                  </span>
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      item.isHidden ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {item.isHidden ? 'Hidden' : 'Still live'}
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    {item.openReports} {item.openReports === 1 ? 'report' : 'reports'}
                  </span>
                </div>

                <p className="font-heading font-black text-base text-slate-900 mt-2">{item.title}</p>

                <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs font-semibold text-slate-700">
                  {(Object.keys(REASON_LABELS) as (keyof typeof REASON_LABELS)[])
                    .filter((reason) => item.reasons[reason] > 0)
                    .map((reason) => (
                      <li key={reason}>
                        {REASON_LABELS[reason]}: {item.reasons[reason]}
                      </li>
                    ))}
                </ul>

                {item.notes.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {item.notes.map((note, index) => (
                      <li key={index} className="text-xs text-slate-600 italic">
                        “{note}”
                      </li>
                    ))}
                  </ul>
                )}

                <p className="text-xs text-slate-500 font-medium mt-2">
                  First reported {new Date(item.firstReportedAt).toLocaleDateString('en-IN')}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === item.listingId}
                  onClick={() => handleTakeDown(item)}
                  className="text-xs font-bold"
                >
                  Take down
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={busyId === item.listingId}
                  onClick={() => void resolve(item, 'dismiss')}
                  className="text-xs font-black"
                >
                  {item.isHidden ? 'Dismiss & restore' : 'Dismiss'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
