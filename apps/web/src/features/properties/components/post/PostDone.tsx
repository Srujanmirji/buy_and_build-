import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import type { StreamedMedia } from '../../../../shared/api/listings.api';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';
import { editListingPath, nextActions, notUploaded } from '@buybuild/utils/listing-form/post-health';

/** A picked video or voice-over that did not go up. */
export interface FailedMedia {
  media: StreamedMedia;
  file: File;
  /** Why this file can never go up, or null when trying again may work. */
  refusal: string | null;
}

interface PostDoneProps {
  listing: Listing;
  /** How strong it is now, with the next things worth adding (photos counted as they went up). */
  health: ListingHealth;
  failedMedia: readonly Pick<FailedMedia, 'media' | 'refusal'>[];
  isRetrying: boolean;
  onRetry: () => void;
  /** Where "your listings" is for this poster: the agent workspace has its own. */
  listingsPath?: string;
}

/**
 * Live, and what happens next. Listings are checked after they go live, not
 * before, so the owner is told both — how to share it, and how to earn the
 * Verified badge.
 */
export function PostDone({ listing, health, failedMedia, isRetrying, onRetry, listingsPath = '/account/listings' }: PostDoneProps) {
  const refused = failedMedia.filter((item) => item.refusal);
  const retryable = failedMedia.filter((item) => !item.refusal).map((item) => item.media);
  const heading = useRef<HTMLHeadingElement>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const path = `/properties/${listing.listingCode}`;
  // Only ever rendered in the browser, after posting.
  const url = typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
  const whatsApp = `https://wa.me/?text=${encodeURIComponent(`${listing.title} — ${url}`)}`;
  // An agent's or builder's listing waits for our team: no public page to share yet.
  const isWaiting = listing.status === 'pending_review';

  // The form that had focus is gone; put the reader on the outcome.
  useEffect(() => heading.current?.focus(), []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <div className="property-post-done">
      <span className="property-post-done-mark" aria-hidden="true">
        <MarketplaceIcon name="check" className="h-6 w-6" />
      </span>
      <h2 ref={heading} tabIndex={-1}>
        {isWaiting ? 'Waiting for approval' : 'Your listing is live'}
      </h2>
      {isWaiting ? (
        <p>
          Our team checks some listings before buyers see them.
          We will tell you when <strong>{listing.title}</strong> is live.
        </p>
      ) : (
        <p>
          Buyers can find <strong>{listing.title}</strong> now. Our team checks new listings after they
          go live; if anything needs changing, you will see a note in your account.
        </p>
      )}

      {refused.map(({ media, refusal }) => (
        <div key={media} className="property-post-warning" role="alert">
          <p>
            {notUploaded({ photos: 0, floorPlans: 0, media: [media] })} {refusal}
          </p>
          <Link className="property-outline-button" to={editListingPath(listing.id, 'photos')}>
            Choose another file
          </Link>
        </div>
      ))}
      {retryable.length > 0 ? (
        <div className="property-post-warning" role="alert">
          <p>
            {notUploaded({
              photos: 0,
              floorPlans: 0,
              media: retryable,
            })}
          </p>
          <button type="button" className="property-outline-button" onClick={onRetry} disabled={isRetrying}>
            {isRetrying ? 'Uploading…' : 'Try again'}
          </button>
        </div>
      ) : null}

      <div className="property-post-actions">
        {isWaiting ? (
          <Link className="property-primary-button" to={listingsPath}>
            See your listings
          </Link>
        ) : (
          <>
            <Link className="property-primary-button" to={path}>
              See your listing
            </Link>
            <Link className="property-outline-button" to={listingsPath}>
              Manage your listings
            </Link>
          </>
        )}
      </div>

      {isWaiting ? null : (
      <section className="property-post-share" aria-labelledby="post-share-heading">
        <h3 id="post-share-heading">Share it</h3>
        <div className="property-post-share-actions">
          <a className="property-outline-button" href={whatsApp} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp
          </a>
          <button type="button" className="property-outline-button" onClick={() => void copyLink()}>
            Copy link
          </button>
        </div>
        <p className="property-post-hint" role="status">
          {copyState === 'copied'
            ? 'Link copied.'
            : copyState === 'failed'
              ? `Could not copy. The link is ${url}`
              : ''}
        </p>
      </section>
      )}

      <section className="property-post-next" aria-labelledby="post-next-heading">
        <h3 id="post-next-heading">Next steps</h3>
        <div className="property-post-done-strength">
          <label htmlFor="post-done-strength">
            <strong>Listing strength</strong> <span>{health.percent}%</span>
          </label>
          <progress id="post-done-strength" value={health.percent} max={100} />
        </div>
        <ul className="property-post-done-actions">
          {nextActions(health, listing).map((action) => (
            <li key={action.label}>
              {action.text}{' '}
              <Link
                className="property-post-textlink"
                to={action.step ? editListingPath(listing.id, action.step) : listingsPath}
              >
                {action.label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="property-post-hint">
          <strong>Mark it rented or sold</strong> when it is, so nobody calls about it.
        </p>
      </section>

      <Link className="property-post-textlink" to="/properties/post" reloadDocument>
        Post another property
      </Link>
    </div>
  );
}
