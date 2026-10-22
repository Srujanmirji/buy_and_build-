import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import type { PickedPhoto } from './PhotosStep';

interface PostDoneProps {
  listing: Listing;
  failed: PickedPhoto[];
  isRetrying: boolean;
  onRetry: () => void;
}

/**
 * Live, and what happens next. Listings are checked after they go live, not
 * before, so the owner is told both — and how to earn the Verified badge.
 */
export function PostDone({ listing, failed, isRetrying, onRetry }: PostDoneProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  // The form that had focus is gone; put the reader on the outcome.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="property-post-done">
      <h2 ref={heading} tabIndex={-1}>
        Your listing is live
      </h2>
      <p>
        Buyers can find <strong>{listing.title}</strong> now. Our team will check it shortly; if
        anything needs changing, you will see a note on your account.
      </p>

      {failed.length > 0 ? (
        <div className="property-post-warning" role="alert">
          <p>
            {failed.length === 1 ? 'One photo' : `${failed.length} photos`} did not upload.
          </p>
          <button type="button" className="property-outline-button" onClick={onRetry} disabled={isRetrying}>
            {isRetrying ? 'Uploading…' : 'Try again'}
          </button>
        </div>
      ) : null}

      <div className="property-post-actions">
        <Link className="property-primary-button" to={`/properties/${listing.listingCode}`}>
          See your listing
        </Link>
        <Link className="property-outline-button" to="/account#your-listings">
          Manage it from your account
        </Link>
      </div>

      <p className="property-post-hint">
        Want the <strong>Verified</strong> badge? Upload a document showing you own it, such as a
        sale deed or tax receipt, from your account. Only our team sees it.
      </p>
    </div>
  );
}
