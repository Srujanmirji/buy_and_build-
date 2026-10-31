import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatINR } from '@buybuild/utils/formatters';
import { fetchMyListings } from '../../../shared/api/listings.api';
import { fetchReceivedRevealCounts } from '../../../shared/api/reveals.api';
import { ListingEditor } from '../../../shared/components/ListingEditor';
import { placeName } from '../../../shared/lib/place-name';

const STATUS: Record<string, { label: string; style: string }> = {
  published: { label: 'Live', style: 'bg-emerald-100 text-emerald-800' },
  unavailable: { label: 'Sold or rented', style: 'bg-slate-200 text-slate-700' },
  rejected: { label: 'Taken down', style: 'bg-rose-100 text-rose-800' },
  paused: { label: 'Paused for a check', style: 'bg-amber-100 text-amber-900' },
  archived: { label: 'Archived', style: 'bg-slate-200 text-slate-700' },
};

/**
 * The properties this account has posted.
 *
 * Owners had nowhere to see their own listings on the website — the only
 * list was inside the agent portal. Same editor as agents use, so an owner
 * can correct a listing, mark it sold and upload proof of ownership for the
 * Verified badge.
 */
export function YourListings() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  // Null when the counts could not be read: the listings still show, without them.
  const [askedCounts, setAskedCounts] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [mine, counts] = await Promise.all([
        fetchMyListings(),
        fetchReceivedRevealCounts().catch(() => null),
      ]);
      setListings(mine);
      setAskedCounts(counts);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your listings.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="your-listings-heading" className="space-y-3" id="your-listings">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="your-listings-heading" className="font-heading font-black text-lg text-on-surface">
          Your listings
        </h2>
        <Link
          to="/properties/post"
          className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-sm font-black text-on-surface no-underline hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
        >
          Post a property
        </Link>
      </div>

      {error ? (
        <Card>
          <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-4">
            <p className="text-sm font-bold text-error">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface hover:bg-surface-container-low"
            >
              Try again
            </button>
          </div>
        </Card>
      ) : listings === null ? (
        <Card>
          <p role="status" className="text-sm font-bold text-on-surface-variant py-6 text-center">
            Loading your listings…
          </p>
        </Card>
      ) : listings.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center">
            You have not posted a property yet. It is free, and goes live as soon as you post.
          </p>
        </Card>
      ) : (
        <ul className="space-y-3" data-testid="your-listings">
          {listings.map((listing) => {
            const status = STATUS[listing.status] ?? {
              label: listing.status.replace(/_/g, ' '),
              style: 'bg-slate-100 text-slate-700',
            };
            const price = listing.purpose === 'sale' ? listing.salePricePaise : listing.monthlyRentPaise;

            return (
              <li key={listing.id}>
                <Card padding="none" className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${status.style}`}
                    >
                      {status.label}
                    </span>
                    {listing.isVerified ? (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Verified
                      </span>
                    ) : null}
                  </div>
                  <p className="font-heading font-black text-base text-on-surface">
                    {listing.status === 'published' ? (
                      <Link to={`/properties/${listing.listingCode}`} className="hover:underline">
                        {listing.title}
                      </Link>
                    ) : (
                      listing.title
                    )}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {placeName(listing.localityPublic, listing.city)} ·{' '}
                    {price ? `${formatINR(price)}${listing.purpose === 'rent' ? ' a month' : ''}` : 'No price given'}{' '}
                    · posted {new Date(listing.createdAt).toLocaleDateString('en-IN')}
                  </p>

                  {askedCounts !== null && listing.status !== 'rejected' ? (
                    <p className="text-xs font-semibold text-on-surface">
                      {(askedCounts[listing.listingCode] ?? 0) === 0 ? (
                        'Nobody has asked for your number yet'
                      ) : (
                        <Link to="/account/leads" className="hover:underline">
                          {askedCounts[listing.listingCode] === 1
                            ? '1 person asked for your number'
                            : `${askedCounts[listing.listingCode]} people asked for your number`}
                        </Link>
                      )}
                    </p>
                  ) : null}

                  {/* The reviewer's note is the only thing that says why a listing went. */}
                  {listing.status === 'rejected' && listing.reviewerFeedback ? (
                    <p className="text-xs font-bold text-rose-900 bg-rose-50 border border-rose-200 rounded-lg p-3">
                      Taken down: {listing.reviewerFeedback}
                    </p>
                  ) : null}

                  {listing.status !== 'rejected' && listing.status !== 'archived' ? (
                    <ListingEditor
                      listing={listing}
                      onChanged={(saved) =>
                        setListings((current) => current?.map((item) => (item.id === saved.id ? saved : item)) ?? null)
                      }
                    />
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
