import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { fetchMyListings } from '../../../shared/api/listings.api';
import { SavedNotice } from '../../../shared/components/SavedNotice';
import { ListingEditor } from '../../../shared/components/ListingEditor';
import { PostAgainButton } from '../../../shared/components/PostAgainButton';
import { formatINR } from '@buybuild/utils/formatters';

/**
 * The agent's own listings, read from the server.
 *
 * This previously listed localStorage drafts and offered pause, resume,
 * archive and duplicate. None of those exist on the API, so they moved
 * local-only data around and had no effect on anything a buyer could see.
 * Showing the real listings and nothing else is smaller and honest; the
 * actions come back when there are endpoints behind them.
 */
const STATUS_STYLE: Record<string, string> = {
  published: 'bg-emerald-100 text-emerald-800',
  unavailable: 'bg-slate-200 text-slate-700',
  rejected: 'bg-rose-100 text-rose-800',
  paused: 'bg-amber-100 text-amber-900',
  expired: 'bg-rose-100 text-rose-800',
  archived: 'bg-slate-200 text-slate-700',
};

const STATUS_LABEL: Record<string, string> = {
  published: 'Live',
  unavailable: 'Sold or rented',
  rejected: 'Taken down',
  paused: 'Paused',
  expired: 'Expired',
  archived: 'Archived',
};

export function AgentListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [loadError, setLoadError] = useState('');

  // Set by the form after a successful publish, so the agent gets confirmation
  // on the page they land on rather than a toast they may miss mid-navigation.
  const publishedCode = searchParams.get('published');
  // An agent's or builder's listing waits for an admin before buyers see it.
  const isWaiting = searchParams.get('waiting') === '1';

  const load = useCallback(async () => {
    try {
      setListings(await fetchMyListings());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load your listings.');
    }
  }, []);

  useEffect(() => {
    document.title = 'My Property Listings — Buy N Build';
    void load();
  }, [load]);

  const dismissPublishedNotice = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('published');
    setSearchParams(next, { replace: true });
  };

  return (
    <AgentWorkspaceShell title="My Listings">
      <div className="space-y-5" data-testid="agent-listings-page">
        <SavedNotice />
        {publishedCode && (
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-start justify-between gap-4"
          >
            <span>
              {isWaiting
                ? `${publishedCode} is waiting for approval. Buyers will see it once our team approves it, and any referral code you entered is paid then. If you are listing for an owner, add their authorisation letter now with Edit details on the listing below (it is on the last step), so our team has it.`
                : `${publishedCode} is live. Buyers can see it now — our team reviews listings afterwards, and any referral code you entered is paid once it passes.`}
            </span>
            <button
              type="button"
              onClick={dismissPublishedNotice}
              className="text-xs font-black text-emerald-700 hover:text-emerald-900 cursor-pointer bg-transparent border-none shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading font-black text-lg text-slate-900">Your listings</h2>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              {listings === null ? 'Loading…' : `${listings.length} total`} · our team approves
              each new listing before buyers see it
            </p>
          </div>
          <Link to="/agent/listings/new">
            <Button
              variant="primary"
              size="sm"
              className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink border-none"
            >
              Add a property
            </Button>
          </Link>
        </div>

        {loadError && (
          <div
            role="alert"
            className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
            data-testid="listings-error"
          >
            {loadError}
            <Button variant="outline" size="sm" onClick={() => void load()} className="ml-3 text-xs">
              Try again
            </Button>
          </div>
        )}

        {listings === null && !loadError && (
          <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
            Loading your listings…
          </div>
        )}

        {listings?.length === 0 && (
          <div className="py-14 text-center">
            <p className="text-sm font-bold text-slate-700">You have not posted anything yet.</p>
            <p className="text-xs text-slate-500 mt-1">
              A property you post goes live once our team approves it.
            </p>
          </div>
        )}

        {listings && listings.length > 0 && (
          <ul className="space-y-3">
            {listings.map((listing) => {
              const price =
                listing.purpose === 'sale' ? listing.salePricePaise : listing.monthlyRentPaise;

              return (
                <li
                  key={listing.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {listing.listingCode}
                    </span>
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        STATUS_STYLE[listing.status] ?? 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {STATUS_LABEL[listing.status] ?? listing.status.replace(/_/g, ' ')}
                    </span>
                    {listing.referralCode && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        Referral {listing.referralCode}
                      </span>
                    )}
                  </div>

                  <p className="font-heading font-black text-base text-slate-900">
                    {listing.title}
                  </p>
                  <p className="text-xs text-slate-600 font-semibold">
                    {listing.propertyType.replace(/_/g, ' ')} · {listing.localityPublic},{' '}
                    {listing.city}
                    {listing.pincode ? ` — ${listing.pincode}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 font-medium">
                    {price ? formatINR(price) : 'No price given'} · posted{' '}
                    {new Date(listing.createdAt).toLocaleDateString('en-IN')}
                  </p>

                  {/* The reviewer's note is the only thing that tells a seller
                      why their listing disappeared, so it must be shown. */}
                  {listing.status === 'rejected' && listing.reviewerFeedback && (
                    <div role="note" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-900">
                      <p className="text-xs font-black uppercase tracking-wider">Why it was taken down</p>
                      <p className="mt-1 text-sm font-semibold">{listing.reviewerFeedback}</p>
                    </div>
                  )}

                  {/* A taken-down listing cannot be edited, which is also what
                      the API says: it can be posted again as a new one. */}
                  {(listing.status === 'rejected' || listing.status === 'archived') && (
                    <PostAgainButton listing={listing} />
                  )}
                  {listing.status !== 'rejected' && listing.status !== 'archived' && (
                    <ListingEditor
                      listing={listing}
                      onChanged={(saved) =>
                        setListings(
                          (current) =>
                            current?.map((item) => (item.id === saved.id ? saved : item)) ?? null,
                        )
                      }
                      onDeleted={() =>
                        setListings((current) => current?.filter((item) => item.id !== listing.id) ?? null)
                      }
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AgentWorkspaceShell>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentListingsPage;
