import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { SavedNotice } from '../../../shared/components/SavedNotice';
import { ShowMoreListings } from '../../../shared/components/ShowMoreListings';
import { useMyListings } from '../../../shared/hooks/use-my-listings';
import { ListingEditor } from '../../../shared/components/ListingEditor';
import { PostAgainButton } from '../../../shared/components/PostAgainButton';
import { formatINR } from '@buybuild/utils/formatters';
import { LISTING_STATUS } from '../../../shared/lib/listing-status';

/**
 * The agent's own listings, read from the server.
 *
 * Posting and editing happen in the shared post form (reached through
 * /agent/listings/new and the Edit details link), so a draft started on any
 * device is listed here and resumed there. Drafts kept by the old agent form
 * in this browser's localStorage are not read: that form is gone, and what it
 * held was never on the server.
 */
export function AgentListingsPage() {
  const { listings, setListings, total, hasMore, isLoadingMore, moreError, reload, loadMore, remove } = useMyListings();
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    try {
      await reload();
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load your listings.');
    }
  }, [reload]);

  useEffect(() => {
    document.title = 'My Property Listings — Buy N Build';
    void load();
  }, [load]);

  return (
    <AgentWorkspaceShell title="My Listings">
      <div className="space-y-5" data-testid="agent-listings-page">
        <SavedNotice />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading font-black text-lg text-slate-900">Your listings</h2>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              {listings === null ? 'Loading…' : `${total} total`} · our team approves
              each new listing before buyers see it
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/agent/listings/new">
              <Button
                variant="primary"
                size="sm"
                className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink border-none"
              >
                Add a property
              </Button>
            </Link>
            <Link to="/agent/listings/new?role=builder">
              <Button variant="outline" size="sm" className="text-xs font-black">
                Add as a builder
              </Button>
            </Link>
          </div>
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
              const status = LISTING_STATUS[listing.status];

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
                        status?.style ?? 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {status?.label ?? listing.status.replace(/_/g, ' ')}
                    </span>
                    {listing.referralCode && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        Referral {listing.referralCode}
                      </span>
                    )}
                  </div>

                  <p className="font-heading font-black text-base text-slate-900">
                    {/* A draft has no title until a later step of the form gives it one. */}
                    {listing.title || 'Untitled draft'}
                  </p>
                  <p className="text-xs text-slate-600 font-semibold">
                    {listing.propertyType.replace(/_/g, ' ')}
                    {listing.localityPublic ? ` · ${listing.localityPublic}, ${listing.city}` : ''}
                    {listing.pincode ? ` — ${listing.pincode}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 font-medium">
                    {price ? formatINR(price) : 'No price given'} · started{' '}
                    {new Date(listing.createdAt).toLocaleDateString('en-IN')}
                  </p>

                  {listing.status === 'pending_review' && (
                    <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 mt-2">
                      Waiting for approval. Buyers will see it once our team approves it, and any
                      referral code is paid then. Listing for an owner? Add their authorisation
                      letter on the last step of Edit details.
                    </p>
                  )}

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

                  {listing.status === 'draft' && (
                    <div className="pt-3 mt-1 border-t border-slate-100">
                      <Link
                        to={`/properties/post?draft=${encodeURIComponent(listing.id)}`}
                        state={{ returnTo: '/agent/listings' }}
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-xs font-bold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        Continue this draft
                      </Link>
                    </div>
                  )}

                  {/* Nothing more can be done with a listing an admin took
                      down, which is also what the API says. */}
                  {listing.status !== 'draft' &&
                    listing.status !== 'rejected' &&
                    listing.status !== 'archived' && (
                      <ListingEditor
                        listing={listing}
                        onChanged={(saved) =>
                          setListings(
                            (current) =>
                              current?.map((item) => (item.id === saved.id ? saved : item)) ?? null,
                          )
                        }
                        onDeleted={() => remove(listing.id)}
                      />
                    )}
                </li>
              );
            })}
          </ul>
        )}

        {hasMore && listings ? (
          <ShowMoreListings
            shown={listings.length}
            total={total}
            isLoading={isLoadingMore}
            error={moreError}
            onMore={() => void loadMore()}
          />
        ) : null}
      </div>
    </AgentWorkspaceShell>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentListingsPage;
