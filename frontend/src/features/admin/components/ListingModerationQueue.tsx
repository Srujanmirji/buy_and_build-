import { useCallback, useEffect, useState } from 'react';
import type { Listing } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchModerationQueue, moderateListing } from '../../listings/listings.client';
import { PAISE_PER_POINT } from '../../referral/types';
import { formatINR } from '../../../lib/formatters';

/**
 * The live moderation queue.
 *
 * Reads pending listings from the server and moderates them there. It used to
 * work on a fixture array held in component state, which meant an approval —
 * and the ₹400 it spends — existed only in the browser that clicked it.
 */
export function ListingModerationQueue() {
  const [items, setItems] = useState<Listing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      setItems(await fetchModerationQueue());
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

  /**
   * Approving is a spending decision, and the server makes it.
   *
   * The response says whether the referring agent was paid and, when not, why.
   * A refused award never blocks the listing — it still publishes, and the
   * admin is told plainly that nobody was paid.
   */
  const moderate = async (id: string, decision: 'approve' | 'reject', reviewerFeedback?: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      const { award } = await moderateListing(id, { decision, reviewerFeedback });

      if (decision === 'reject') {
        setNotice('Listing rejected. The reason has been recorded for the poster.');
      } else if (award.paid && award.points && award.agentCode) {
        setNotice(
          `Approved. ${formatINR(award.points * PAISE_PER_POINT)} credited to ${award.agentCode}.`,
        );
      } else if (award.reason && award.reason !== 'no_referral_code') {
        setNotice(`Approved. No referral payout — ${award.reason.replace(/_/g, ' ')}.`);
      } else {
        setNotice('Approved and published.');
      }

      setItems((prev) => prev.filter((entry) => entry.id !== id));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not moderate this listing.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = (id: string) => {
    // The API refuses a rejection without a reason: whoever posted this is
    // owed an explanation they can act on.
    const reason = window.prompt('Why is this listing being rejected? The poster will see this.');
    if (!reason?.trim()) return;
    void moderate(id, 'reject', reason.trim());
  };

  if (isLoading) {
    return (
      <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
        Loading the moderation queue…
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        data-testid="moderation-error"
      >
        {loadError}
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="listing-moderation-queue">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading font-black text-lg text-slate-900">Listings awaiting review</h2>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            {items.length} pending · approving a listing that quoted a referral code pays that agent
          </p>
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

      {items.length === 0 ? (
        <div className="py-14 text-center">
          <p className="text-sm font-bold text-slate-700">Nothing waiting for review.</p>
          <p className="text-xs text-slate-500 mt-1">New submissions appear here automatically.</p>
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
                <div className="min-w-0 grow">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {item.listingCode}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      {item.purpose === 'sale' ? 'For sale' : 'For rent'}
                    </span>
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
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => handleReject(item.id)}
                    className="text-xs font-bold"
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={busyId === item.id}
                    onClick={() => void moderate(item.id, 'approve')}
                    className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink border-none"
                  >
                    Approve
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
