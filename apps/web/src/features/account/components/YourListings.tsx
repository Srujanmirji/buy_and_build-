import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { fetchReceivedRevealCounts } from '../../../shared/api/reveals.api';
import { SavedNotice } from '../../../shared/components/SavedNotice';
import { ShowMoreListings } from '../../../shared/components/ShowMoreListings';
import { useMyListings } from '../../../shared/hooks/use-my-listings';
import { LISTING_STATUS } from '../../../shared/lib/listing-status';
import { MyListingCard } from './MyListingCard';
import { StatusFilter, countByStatus } from './StatusFilter';

/**
 * The properties this account has posted.
 *
 * Owners had nowhere to see their own listings on the website — the only
 * list was inside the agent portal. Same editor as agents use, so an owner
 * can correct a listing, mark it sold and upload proof of ownership for the
 * Verified badge.
 */
export function YourListings() {
  const { listings, setListings, total, hasMore, isLoadingMore, moreError, reload, loadMore, remove } = useMyListings();
  // Null when the counts could not be read: the listings still show, without them.
  const [askedCounts, setAskedCounts] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');
  const [params] = useSearchParams();
  const only = params.get('status');
  // A listing the owner just changed stays under the filter it was on until the
  // filter changes, so renewing an expired one doesn't vanish with its confirmation.
  const [kept, setKept] = useState<{ filter: string | null; ids: ReadonlySet<string> }>({
    filter: only,
    ids: new Set(),
  });
  // Any change of filter starts it afresh, including a return to this one.
  if (kept.filter !== only) setKept({ filter: only, ids: new Set() });
  const keptIds = kept.ids;
  const shown =
    listings && only
      ? listings.filter((listing) => listing.status === only || keptIds.has(listing.id))
      : listings;

  const load = useCallback(async () => {
    setError('');
    try {
      const [, counts] = await Promise.all([reload(), fetchReceivedRevealCounts().catch(() => null)]);
      setAskedCounts(counts);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your listings.');
    }
  }, [reload]);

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

      <SavedNotice />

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
        <>
          <StatusFilter
            label="Show listings that are"
            options={countByStatus(
              listings,
              (listing) => listing.status,
              Object.entries(LISTING_STATUS).map(([value, { label }]) => [value, label]),
            )}
          />
          {shown?.length === 0 ? (
            <Card>
              <p className="text-sm text-on-surface-variant py-6 text-center">
                None of your listings are{' '}
                {(LISTING_STATUS[only ?? '']?.label ?? only ?? '').toLowerCase()} right now.
              </p>
            </Card>
          ) : null}
          <ul className="space-y-3" data-testid="your-listings">
            {(shown ?? []).map((listing) => (
              <li key={listing.id}>
                <MyListingCard
                  listing={listing}
                  askedCount={askedCounts === null ? null : (askedCounts[listing.listingCode] ?? 0)}
                  // An edit returns the listing without its cover; keep the one on screen.
                  onSaved={(saved) => {
                    // Merged into the latest set: another card's change may have landed since.
                    // A change that lands after the filter moved on has no card to keep.
                    setKept((current) =>
                      current.filter === only
                        ? { filter: only, ids: new Set([...current.ids, saved.id]) }
                        : current,
                    );
                    setListings(
                      (current) =>
                        current?.map((item) =>
                          item.id === saved.id
                            ? { ...saved, coverImageUrl: item.coverImageUrl }
                            : item,
                        ) ?? null,
                    );
                  }}
                  onPhotosChanged={() => void load()}
                  onDeleted={() => remove(listing.id)}
                />
              </li>
            ))}
          </ul>
          {hasMore ? (
            <ShowMoreListings
              shown={listings.length}
              total={total}
              isLoading={isLoadingMore}
              error={moreError}
              onMore={() => void loadMore()}
            />
          ) : null}
        </>
      )}
    </section>
  );
}
