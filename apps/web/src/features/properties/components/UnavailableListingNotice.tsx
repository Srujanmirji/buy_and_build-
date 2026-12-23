import { Link } from 'react-router';
import type { PublicListing, UnavailableListing } from '@buybuild/contracts/types';

import { placeName } from '../../../shared/lib/place-name';
import { SimilarListings } from './DetailExtras';

/**
 * A paused or expired listing's page: the URL may have been shared, so it says what
 * happened and where to go next rather than a bare 404. It carries only what
 * the API's stub allows: no price, no contact.
 */
export function UnavailableListingNotice({
  listing,
  similar,
}: {
  listing: UnavailableListing;
  similar: PublicListing[];
}) {
  const place = placeName(listing.localityPublic, listing.city);

  return (
    <div className="property-detail-page">
      <div className="property-detail-card">
        <h1>This property is no longer available</h1>
        <p role="status" className="property-detail-closed">
          {listing.reason === 'expired'
            ? `${listing.title} in ${place} is no longer listed. The listing has expired, and the poster is not taking enquiries.`
            : `${listing.title} in ${place} is temporarily unavailable. The poster has paused it and is not taking enquiries right now.`}{' '}
          <Link to="/properties">Back to search</Link>.
        </p>
      </div>
      {similar.length > 0 && (
        <SimilarListings title={`Similar listings in ${listing.city}`} listings={similar} />
      )}
    </div>
  );
}
