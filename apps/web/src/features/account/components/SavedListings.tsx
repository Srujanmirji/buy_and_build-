import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { PublicListing, UnavailableListing } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { fetchShortlist } from '../../../shared/api/shortlist.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { setSaved } from '../../../shared/stores/shortlist.store';
import { photoAt } from '../../../shared/lib/photo-size';
import { placeName } from '../../../shared/lib/place-name';
import { RowsSkeleton } from './RowsSkeleton';

/**
 * Properties this buyer saved to come back to, newest first.
 *
 * A saved listing that has since sold, expired or been paused stays, saying so
 * — a buyer who saved it would otherwise wonder where it went.
 */
export function SavedListings() {
  const [listings, setListings] = useState<PublicListing[] | null>(null);
  const [gone, setGone] = useState<UnavailableListing[]>([]);
  const [error, setError] = useState('');
  const [removeError, setRemoveError] = useState('');
  /** The last one removed, while it can still be put back. */
  const [removed, setRemoved] = useState<{ listingCode: string; title: string } | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The pressed Remove is gone: the keyboard goes to the way back.
  useEffect(() => undoButton.current?.focus(), [removed]);

  const load = useCallback(async () => {
    setError('');
    try {
      const shortlist = await fetchShortlist();
      setListings(shortlist.items);
      setGone(shortlist.noLongerListed ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your saved properties.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** `canUndo` is false for a paused or expired home: the server saves only listed ones. */
  async function remove(
    { listingCode, title }: { listingCode: string; title: string },
    canUndo = true,
  ) {
    const warning = `Remove “${title}” from saved? You cannot save it again while it is not listed.`;
    if (!canUndo && !window.confirm(warning)) return;
    setRemoveError('');
    try {
      await setSaved(listingCode, false);
      setListings((current) => current?.filter((item) => item.listingCode !== listingCode) ?? null);
      setGone((current) => current.filter((item) => item.listingCode !== listingCode));
      if (canUndo) setRemoved({ listingCode, title });
      else heading.current?.focus();
    } catch (cause) {
      setRemoveError(cause instanceof Error ? cause.message : 'Could not remove this property.');
    }
  }

  async function undo(listingCode: string) {
    setRemoveError('');
    try {
      await setSaved(listingCode, true);
      setRemoved(null);
      // The Undo button goes away: the keyboard goes back to the list.
      heading.current?.focus();
      await load();
    } catch (cause) {
      setRemoveError(
        cause instanceof Error ? cause.message : 'Could not save this property again.',
      );
    }
  }

  return (
    <section aria-labelledby="saved-listings-heading" className="space-y-3" id="saved-listings">
      <h2
        ref={heading}
        tabIndex={-1}
        id="saved-listings-heading"
        className="font-heading font-black text-lg text-on-surface"
      >
        Saved properties
      </h2>

      {removed && (
        <div role="status" className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-bold text-on-surface">Removed {removed.title}.</p>
          <button
            ref={undoButton}
            type="button"
            onClick={() => void undo(removed.listingCode)}
            className="min-h-11 rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface hover:bg-surface-container-low"
          >
            Undo
          </button>
        </div>
      )}
      {removeError && (
        <p role="alert" className="text-sm font-bold text-error">
          {removeError}
        </p>
      )}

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
        <RowsSkeleton label="Loading your saved properties…" height="5.625rem" />
      ) : listings.length + gone.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center">
            Nothing saved yet. Tap the heart on any property to keep it here.{' '}
            <Link to="/properties" className="font-bold text-on-surface underline">
              Browse properties
            </Link>
          </p>
        </Card>
      ) : (
        <>
          <ul className="space-y-3" data-testid="saved-listings">
            {listings.map((listing) => (
              <SavedRow
                key={listing.listingCode}
                listing={listing}
                onRemove={() => void remove(listing)}
              />
            ))}
            {gone.map((listing) => (
              <GoneRow
                key={listing.listingCode}
                listing={listing}
                onRemove={() => void remove(listing, false)}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function SavedRow({ listing, onRemove }: { listing: PublicListing; onRemove: () => void }) {
  const pricePaise = listing.purpose === 'sale' ? listing.salePricePaise : listing.monthlyRentPaise;

  return (
    <li>
      <Card padding="none" className="p-3 flex items-center gap-3">
        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100 flex items-center justify-center">
          {listing.coverImageUrl ? (
            <img
              src={photoAt(listing.coverImageUrl, 480)}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <MarketplaceIcon name="home" className="h-6 w-6 text-slate-400" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {!listing.isAvailable && (
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
              {listing.purpose === 'sale' ? 'Sold' : 'Rented'}
            </span>
          )}
          <p className="font-heading font-black text-sm text-on-surface truncate">
            <Link to={`/properties/${listing.listingCode}`} className="hover:underline">
              {listing.title}
            </Link>
          </p>
          <p className="text-xs text-on-surface-variant truncate">
            {placeName(listing.localityPublic, listing.city)} ·{' '}
            {pricePaise
              ? `${formatPropertyPrice(pricePaise)}${listing.purpose === 'rent' ? ' a month' : ''}`
              : 'Price on request'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${listing.title} from saved`}
          className="min-h-[44px] shrink-0 rounded-xl border border-outline-variant px-3 text-xs font-bold text-on-surface cursor-pointer hover:bg-surface-container-low"
        >
          Remove
        </button>
      </Card>
    </li>
  );
}

/** A saved listing that is paused or expired: only what its public stub says, no price. */
function GoneRow({ listing, onRemove }: { listing: UnavailableListing; onRemove: () => void }) {
  return (
    <li>
      <Card padding="none" className="p-3 flex items-center gap-3">
        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100 flex items-center justify-center">
          <MarketplaceIcon name="home" className="h-6 w-6 text-slate-400" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
            {listing.reason === 'paused' ? 'Paused' : 'No longer listed'}
          </span>
          <p className="font-heading font-black text-sm text-on-surface truncate">
            <Link to={`/properties/${listing.listingCode}`} className="hover:underline">
              {listing.title}
            </Link>
          </p>
          <p className="text-xs text-on-surface-variant truncate">
            {placeName(listing.localityPublic, listing.city)}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${listing.title} from saved`}
          className="min-h-[44px] shrink-0 rounded-xl border border-outline-variant px-3 text-xs font-bold text-on-surface cursor-pointer hover:bg-surface-container-low"
        >
          Remove
        </button>
      </Card>
    </li>
  );
}
