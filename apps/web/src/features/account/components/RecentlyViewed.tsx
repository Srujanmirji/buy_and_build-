import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatINR } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useRecentListings } from '../../../shared/hooks/use-recent-listings';
import { photoAt } from '../../../shared/lib/photo-size';
import { placeName } from '../../../shared/lib/place-name';
import { RowsSkeleton } from './RowsSkeleton';

/**
 * The listings this person opened lately, so they can get back to one.
 * Kept in this browser, not the account: the page says so rather than let
 * someone wonder why their phone shows a different list.
 */
export function RecentlyViewed({ limit, seeAllTo }: { limit?: number; seeAllTo?: string }) {
  const { listings, hasHistory, isLoading, hasFailed } = useRecentListings(limit);

  return (
    <section aria-labelledby="overview-recent" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 id="overview-recent" className="font-heading font-black text-lg text-on-surface">
            Recently viewed
          </h2>
          <p className="text-xs text-on-surface-variant">Kept in this browser only.</p>
        </div>
        {seeAllTo && listings.length > 0 ? (
          <Link to={seeAllTo} className="text-sm font-bold text-primary">
            See all
          </Link>
        ) : null}
      </div>
      {isLoading ? (
        <RowsSkeleton
          label="Loading what you viewed…"
          height="5.125rem"
          rows={2}
          className="grid gap-2 sm:grid-cols-2"
        />
      ) : hasFailed ? (
        <p role="alert" className="text-sm font-bold text-error">
          Could not load the listings you viewed. Check your connection and reload.
        </p>
      ) : listings.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant">
            {hasHistory
              ? 'The listings you viewed have since been rented, sold or taken down.'
              : 'Listings you open appear here, so you can get back to them.'}{' '}
            <Link to="/properties" className="font-bold text-primary">
              Browse properties
            </Link>
          </p>
        </Card>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2" data-testid="recently-viewed">
          {listings.map((listing) => (
            <li key={listing.id} className="min-w-0">
              <RecentRow listing={listing} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentRow({ listing }: { listing: PublicListing }) {
  const price = listing.purpose === 'sale' ? listing.salePricePaise : listing.monthlyRentPaise;
  return (
    <Card padding="none" className="flex items-center gap-3 p-3">
      <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
        {listing.coverImageUrl ? (
          <img src={photoAt(listing.coverImageUrl, 480)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <MarketplaceIcon name="camera" className="h-5 w-5 text-slate-400" />
        )}
      </div>
      <div className="min-w-0">
        <Link
          to={`/properties/${listing.listingCode}`}
          className="block truncate text-sm font-bold text-on-surface no-underline hover:underline"
        >
          {listing.title}
        </Link>
        <p className="truncate text-xs text-on-surface-variant">
          {placeName(listing.localityPublic, listing.city)}
          {price ? ` · ${formatINR(price)}${listing.purpose === 'rent' ? ' a month' : ''}` : ''}
        </p>
      </div>
    </Card>
  );
}
