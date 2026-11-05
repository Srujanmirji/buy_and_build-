import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { fetchPublicListing } from '../../../shared/api/listings-search.api';
import {
  RECENTLY_VIEWED,
  SAVED_SEARCHES,
  type SavedSearch,
  useBrowserList,
} from '../browser-lists';
import { PropertyCard } from './PropertyCard';
import { PropertyIcon } from './PropertyIcon';

const SHOWN = 4;

/**
 * Saved searches and recently viewed listings, from this browser only. A
 * first-time visitor has neither, and sees nothing here rather than an empty
 * box. Listings are fetched fresh, so a price change or a sale shows.
 */
export function YourActivity() {
  const saved = useBrowserList<SavedSearch>(SAVED_SEARCHES.key);
  const recentCodes = useBrowserList<string>(RECENTLY_VIEWED.key);
  const [recent, setRecent] = useState<PublicListing[]>([]);
  const codesKey = recentCodes.slice(0, SHOWN).join(',');

  useEffect(() => {
    if (!codesKey) return;
    let isCurrent = true;
    Promise.all(codesKey.split(',').map((code) => fetchPublicListing(code).catch(() => null)))
      .then((found) => {
        // A listing that failed to load or was taken down simply drops out.
        if (isCurrent)
          setRecent(found.filter((l): l is PublicListing => l !== null && l.isAvailable));
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [codesKey]);

  const visibleRecent = codesKey ? recent : [];
  if (saved.length === 0 && visibleRecent.length === 0) return null;

  return (
    <section
      className="property-section property-activity"
      aria-labelledby="property-activity-title"
    >
      <div className="property-section-heading">
        <div>
          <h2 id="property-activity-title">Pick up where you left off</h2>
          <p>Kept in this browser only.</p>
        </div>
      </div>
      {saved.length > 0 && (
        <ul className="property-saved-searches" aria-label="Saved searches">
          {saved.map((search) => (
            <li key={search.url}>
              <Link to={search.url}>
                <PropertyIcon name="search" />
                {search.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {visibleRecent.length > 0 && (
        <>
          <h3 className="property-activity-subtitle">Recently viewed</h3>
          <div className="property-card-grid">
            {visibleRecent.map((listing) => (
              <PropertyCard key={listing.id} listing={listing} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
