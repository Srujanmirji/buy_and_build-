import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReportedListingSummary } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { fetchReportedListings, resolveListingReports } from '../../../shared/api/listings.api';
import { ListingReviewContent } from './ListingReviewContent';
import { ReasonDialog } from './ReasonDialog';

const REASON_LABELS: Record<keyof ReportedListingSummary['reasons'], string> = {
  listed_by_broker: 'Listed by a broker',
  sold_or_rented: 'Sold or rented',
  wrong_info: 'Wrong details',
  not_genuine: 'Fake or fraud',
  abusive: 'Abusive or spam',
};

/** The same length every report queue asks for; the most the API takes. */
const TAKE_DOWN_REASON_MIN = 10;
const REVIEWER_FEEDBACK_MAX = 1000;

/**
 * Listings buyers have reported.
 *
 * Three reports from different people hide a listing on their own; this is
 * where someone decides whether that was right. Dismissing puts it back in
 * search, taking down rejects it with a reason the poster reads. Who
 * reported is never shown here either — only how many, why, and their notes.
 */
export function ReportedListingsQueue({ onDecided }: { onDecided?: () => void }) {
  const [items, setItems] = useState<ReportedListingSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [takingDown, setTakingDown] = useState<ReportedListingSummary | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  // The row that held the pressed button leaves the list, so the result takes focus.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const load = useCallback(async (isQuiet = false) => {
    if (!isQuiet) setIsLoading(true);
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

  /** Returns why it could not be saved, or null once it is. */
  const resolve = async (
    item: ReportedListingSummary,
    decision: 'dismiss' | 'take_down',
    reviewerFeedback?: string,
  ): Promise<string | null> => {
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
      // The server sends only the most reported, so there may be more.
      if (items.length === 1) void load(true);
      onDecided?.();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not resolve these reports.';
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = async (item: ReportedListingSummary) => {
    const failure = await resolve(item, 'dismiss');
    if (failure) setNotice(failure);
  };

  // A refusal is thrown, so the dialog shows it and keeps what was typed.
  const confirmTakeDown = async (item: ReportedListingSummary, reason: string) => {
    const failure = await resolve(item, 'take_down', reason);
    if (failure) throw new Error(failure);
    setTakingDown(null);
  };

  if (isLoading) {
    return (
      <div role="status" className="py-8 text-center text-sm font-bold text-slate-600">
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
        <p className="text-xs text-slate-600 font-semibold mt-0.5">
          {items.length === 0
            ? 'Nothing reported.'
            : `${items.length} with open reports · three reports from different people hide a listing until it is checked`}
        </p>
      </div>

      {notice && (
        <div
          ref={noticeRef}
          tabIndex={-1}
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
              {/* basis, not content width: a long description would push the buttons below it. */}
              <div className="min-w-0 flex-1 basis-72">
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

                <p className="text-xs text-slate-600 font-medium mt-2">
                  First reported {new Date(item.firstReportedAt).toLocaleDateString('en-IN')}
                </p>

                <ReportedContent item={item} />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === item.listingId}
                  onClick={() => setTakingDown(item)}
                  className="text-xs font-bold"
                >
                  Take down
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={busyId === item.listingId}
                  onClick={() => void dismiss(item)}
                  className="text-xs font-black"
                >
                  {item.isHidden ? 'Dismiss & restore' : 'Dismiss'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReasonDialog
        isOpen={takingDown !== null}
        title={`Take down ${takingDown?.listingCode ?? ''}`}
        description="It comes off the site, or stays off if the reports have hidden it, and its reports are closed. The poster is sent your reason, so write it for them."
        confirmLabel="Take down"
        minLength={TAKE_DOWN_REASON_MIN}
        maxLength={REVIEWER_FEEDBACK_MAX}
        onConfirm={(reason) => (takingDown ? confirmTakeDown(takingDown, reason) : Promise.resolve())}
        onClose={() => setTakingDown(null)}
      />
    </section>
  );
}

/**
 * What the reports are about. A hidden listing has no public page and is in no
 * other queue, so its text, photos and facts are judged here.
 */
function ReportedContent({ item }: { item: ReportedListingSummary }) {
  const { details } = item;
  const price = details?.purpose === 'sale' ? details.salePricePaise : details?.monthlyRentPaise;
  return (
    <>
      {details && (
        <>
          <p className="text-xs text-slate-600 font-semibold mt-3">
            {details.purpose === 'sale' ? 'For sale' : 'For rent'} ·{' '}
            {details.propertyType.replace(/_/g, ' ')} · {details.localityPublic}, {details.city} ·{' '}
            {price ? formatINR(price) : 'No price given'}
          </p>
          <ListingReviewContent
            listingId={item.listingId}
            title={item.title}
            listingCode={item.listingCode}
            description={details.description ?? ''}
            photos={item.photos ?? []}
            video={item.video ?? null}
            voiceOver={item.voiceOver ?? null}
            videoUrl={details.videoUrl ?? null}
            hasPublicPage={!item.isHidden}
            item={{ details }}
          />
        </>
      )}
      <a
        href={`?tab=listings&q=${encodeURIComponent(item.listingCode)}`}
        className="inline-flex min-h-11 items-center text-xs font-bold text-sky-800 underline underline-offset-2 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
      >
        Owner and status of this listing
      </a>
    </>
  );
}
