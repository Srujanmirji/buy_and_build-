import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import type { StreamedMedia } from '../../../../shared/api/listings.api';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';
import type { PickedPhoto } from './PhotosStep';

interface PostDoneProps {
  listing: Listing;
  /** How strong it is now, with the next things worth adding (photos counted as they went up). */
  health: ListingHealth;
  failed: PickedPhoto[];
  /** A video or voice-over that did not go up. */
  failedMedia: readonly StreamedMedia[];
  isRetrying: boolean;
  onRetry: () => void;
}

/**
 * Live, and what happens next. Listings are checked after they go live, not
 * before, so the owner is told both — how to share it, and how to earn the
 * Verified badge.
 */
export function PostDone({ listing, health, failed, failedMedia, isRetrying, onRetry }: PostDoneProps) {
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
          Our team checks listings from agents and builders before buyers see them, usually within a working day.
          We will tell you when <strong>{listing.title}</strong> is live.
        </p>
      ) : (
        <p>
          Buyers can find <strong>{listing.title}</strong> now. Our team checks new listings after they
          go live; if anything needs changing, you will see a note in your account.
        </p>
      )}

      {failed.length > 0 || failedMedia.length > 0 ? (
        <div className="property-post-warning" role="alert">
          <p>{notUploaded(failed, failedMedia)}</p>
          <button type="button" className="property-outline-button" onClick={onRetry} disabled={isRetrying}>
            {isRetrying ? 'Uploading…' : 'Try again'}
          </button>
        </div>
      ) : null}

      <div className="property-post-actions">
        {isWaiting ? (
          <Link className="property-primary-button" to="/account/listings">
            See your listings
          </Link>
        ) : (
          <>
            <Link className="property-primary-button" to={path}>
              See your listing
            </Link>
            <Link className="property-outline-button" to="/account/listings">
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
              <Link className="property-post-textlink" to="/account/listings">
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

/**
 * At most three things to do next, each fixed from the owner's listings: the
 * strength tips (photos, then details), then the Verified badge until it is
 * earned. The badge proves ownership, so an agent's or builder's listing
 * (the ones that wait for review) is not offered it.
 */
function nextActions(health: ListingHealth, listing: Listing): Array<{ text: string; label: string }> {
  const tips = health.tips.map((tip) => ({ text: tip.text, label: tip.fix === 'photos' ? 'Add photos' : 'Add details' }));
  const verify = listing.isVerified || listing.status === 'pending_review'
    ? []
    : [{ text: 'Upload a document showing you own it, such as a sale deed or tax receipt. Only our team sees it.', label: 'Get verified' }];
  return [...tips, ...verify].slice(0, 3);
}

/** "One photo did not upload." / "2 photos, one floor plan and the video did not upload." */
function notUploaded(failed: readonly PickedPhoto[], media: readonly StreamedMedia[]): string {
  const photos = failed.filter((item) => item.kind === 'photo').length;
  const plans = failed.length - photos;
  const parts = [
    photos === 0 ? '' : photos === 1 ? 'One photo' : `${photos} photos`,
    plans === 0 ? '' : plans === 1 ? 'one floor plan' : `${plans} floor plans`,
    ...media.map((item) => (item === 'video' ? 'the video' : 'the voice-over')),
  ].filter(Boolean);
  const named = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]!;
  return `${named.charAt(0).toUpperCase()}${named.slice(1)} did not upload.`;
}
