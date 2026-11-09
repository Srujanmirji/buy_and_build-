import { Link } from 'react-router';
import { SAVED_SEARCHES, type SavedSearch, useBrowserList } from '../../../shared/lib/browser-lists';
import { useRecentListings } from '../../../shared/hooks/use-recent-listings';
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
  const { listings: visibleRecent } = useRecentListings(SHOWN);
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
