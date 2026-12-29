import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ModerationQueueItem } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { ListingReviewContent } from './ListingReviewContent';
import { ListingVerification } from './ListingVerification';
import { ReasonDialog } from './ReasonDialog';
import { fetchModerationQueue, moderateListing } from '../../../shared/api/listings.api';
import { ApiError } from '../../../shared/api/problem';
import { PAISE_PER_POINT } from '../../../shared/types/referral';
import { formatINR } from '@buybuild/utils/formatters';

/** The most the API returns at once. */
const QUEUE_LIMIT = 100;

/** What the API takes as the reason a listing was rejected or taken down. */
const REASON_MIN = 3;
const REASON_MAX = 1000;
const REJECT_PRESETS = [
  'The photos do not show this property.',
  'The listing carries a phone number or link in the text.',
  'This looks like a duplicate of another listing.',
  'The price or details look wrong. Please correct and post again.',
] as const;

/** Agents' and builders' listings wait for approval; owners' are already live. */
const isHidden = (item: ModerationQueueItem) => item.status === 'pending_review';

/**
 * Listing review.
 *
 * Two kinds of listing wait here: owners', already live and checked after the
 * fact, and agents' and builders', hidden until approved. The queue exists so
 * bad listings can be stopped or taken down, and so the ₹400 referral award has
 * a checkpoint that an agent cannot farm simply by having listings posted under
 * their code.
 */
export function ListingModerationQueue({ onDecided }: { onDecided?: () => void }) {
  const [items, setItems] = useState<ModerationQueueItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ModerationQueueItem | null>(null);
  const [isFullLoad, setIsFullLoad] = useState(false);
  const hasDecided = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const waiting = await fetchModerationQueue();
      setItems(waiting);
      setIsFullLoad(waiting.length >= QUEUE_LIMIT);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load the queue.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Deciding the last card says nothing about what is behind this load, so ask
  // again before saying that everything has been reviewed. Before paint, so the
  // empty message never flashes in between.
  useLayoutEffect(() => {
    if (!hasDecided.current || items.length > 0) return;
    hasDecided.current = false;
    void load();
  }, [items, load]);

  /**
   * Reviewing is a spending decision, and the server makes it.
   *
   * Keeping a listing pays the referring agent; taking it down pays nobody. The
   * response says whether the agent was credited and, when not, why. A refused
   * award never removes the listing — it stays up, and the admin is told plainly
   * that nobody was paid.
   */
  const moderate = async (
    item: ModerationQueueItem,
    decision: 'approve' | 'reject',
    reviewerFeedback?: string,
  ): Promise<string | null> => {
    const { id } = item;
    const approved = isHidden(item) ? 'Approved and now live.' : 'Reviewed and kept.';
    setBusyId(id);
    setNotice(null);
    try {
      const { award } = await moderateListing(id, { decision, reviewerFeedback });

      if (decision === 'reject') {
        const outcome = isHidden(item) ? 'rejected' : 'taken down';
        setNotice(`Listing ${outcome}. The reason has been recorded for the poster.`);
      } else if (award.paid && award.points && award.agentCode) {
        setNotice(
          `${approved} ${formatINR(award.points * PAISE_PER_POINT)} credited to ${award.agentCode}.`,
        );
      } else if (award.reason && award.reason !== 'no_referral_code') {
        setNotice(`${approved} No referral payout — ${award.reason.replace(/_/g, ' ')}.`);
      } else {
        setNotice(approved);
      }

      hasDecided.current = true;
      setItems((prev) => prev.filter((entry) => entry.id !== id));
      onDecided?.();
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not moderate this listing.';
      setNotice(message);
      // 404: someone else reviewed it, reports hid it, or the owner paused or
      // sold it since the queue loaded. There is nothing left to decide.
      if (error instanceof ApiError && error.status === 404) {
        hasDecided.current = true;
        setItems((prev) => prev.filter((entry) => entry.id !== id));
        onDecided?.();
        return null;
      }
      return message;
    } finally {
      setBusyId(null);
    }
  };

  // The API refuses a rejection without a reason: whoever posted this is
  // owed an explanation they can act on. The dialog asks for it.
  const confirmReject = async (item: ModerationQueueItem, reason: string) => {
    const failure = await moderate(item, 'reject', reason);
    if (failure) throw new Error(failure);
    setRejecting(null);
  };

  const hiddenCount = items.filter(isHidden).length;

  return (
    <div className="space-y-5" data-testid="listing-moderation-queue">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading font-black text-lg text-slate-900">
            Listings awaiting review
          </h2>
          {!isLoading && !loadError && (
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              {isFullLoad
                ? `${items.length} left of the first ${QUEUE_LIMIT} · more may be waiting`
                : `${items.length} to review`}
              {hiddenCount > 0 && ` · ${hiddenCount} hidden until you approve`} · keeping one that
              quoted a referral code pays that agent
            </p>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} className="text-xs">
          Refresh
        </Button>
      </div>

      {notice && (
        <div
          role="status"
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold"
        >
          {notice}
        </div>
      )}

      {/* The notice and Refresh stay put while loading again, or when that fails. */}
      {isLoading ? (
        <div
          role="status"
          className="min-h-[100svh] py-16 text-center text-sm font-bold text-slate-500"
        >
          Loading listings…
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
          data-testid="moderation-error"
        >
          {loadError}
        </div>
      ) : items.length === 0 ? (
        <div className="py-14 text-center">
          <p className="text-sm font-bold text-slate-700">Everything has been reviewed.</p>
          <p className="text-xs text-slate-500 mt-1">
            Owners’ listings go live at once. Agents’ and builders’ wait here until you approve them.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const price =
              item.purpose === 'sale' ? item.salePricePaise : item.monthlyRentPaise;

            return (
              <li
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-start justify-between gap-4"
              >
                {/* basis, not content width: a long description would push the buttons below it. */}
                <div className="min-w-0 flex-1 basis-72">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {item.listingCode}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      {item.purpose === 'sale' ? 'For sale' : 'For rent'}
                    </span>
                    {isHidden(item) ? (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-100 text-violet-900">
                        Hidden until approved
                      </span>
                    ) : (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Live
                      </span>
                    )}
                    {item.hasContactDetails && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-900">
                        Possible contact details in the text
                      </span>
                    )}
                    {item.referralCode && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        Referral {item.referralCode}
                      </span>
                    )}
                  </div>

                  <p className="font-heading font-black text-base text-slate-900 mt-2">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-600 font-semibold mt-1">
                    {item.propertyType.replace(/_/g, ' ')} · {item.localityPublic}, {item.city},{' '}
                    {item.state}
                    {item.pincode ? ` — ${item.pincode}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    {price ? formatINR(price) : 'No price given'} · submitted{' '}
                    {new Date(item.createdAt).toLocaleDateString('en-IN')}
                  </p>

                  <ListingReviewContent
                    listingId={item.id}
                    title={item.title}
                    listingCode={item.listingCode}
                    description={item.description}
                    photos={item.photos}
                    video={item.video}
                    voiceOver={item.voiceOver}
                    videoUrl={item.videoUrl}
                    hasPublicPage={!isHidden(item)}
                    item={item}
                  />

                  <ListingVerification listingId={item.id} isVerified={item.isVerified} />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => setRejecting(item)}
                    className="text-xs font-bold"
                  >
                    {isHidden(item) ? 'Reject' : 'Take down'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={busyId === item.id}
                    onClick={() => void moderate(item, 'approve')}
                    className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink border-none"
                  >
                    {isHidden(item) ? 'Approve & pay' : 'Keep & pay'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ReasonDialog
        isOpen={rejecting !== null}
        title={rejecting && isHidden(rejecting) ? 'Reject this listing' : 'Take this listing down'}
        description={`${rejecting?.listingCode ?? ''} will ${rejecting && isHidden(rejecting) ? 'not go live' : 'come off the site'}. The poster is sent your reason, so write it for them.`}
        confirmLabel={rejecting && isHidden(rejecting) ? 'Reject listing' : 'Take down'}
        minLength={REASON_MIN}
        maxLength={REASON_MAX}
        presets={REJECT_PRESETS}
        onConfirm={(reason) => (rejecting ? confirmReject(rejecting, reason) : Promise.resolve())}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
