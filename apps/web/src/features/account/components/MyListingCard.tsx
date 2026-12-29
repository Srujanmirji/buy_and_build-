import { useId, useState } from 'react';
import { Link } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatINR } from '@buybuild/utils/formatters';
import { ListingDocuments } from '../../../shared/components/ListingDocuments';
import { ListingEditor } from '../../../shared/components/ListingEditor';
import { PostAgainButton } from '../../../shared/components/PostAgainButton';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { placeName } from '../../../shared/lib/place-name';
import { editListingPath } from '@buybuild/utils/listing-form/post-health';
import { listingHealth } from '@buybuild/utils/listing-form/listing-health';
import { LISTING_STATUS, renewalDue } from '../../../shared/lib/listing-status';
import { ListingPhotoManager } from './ListingPhotoManager';
import { ListingStrengthBar, type StrengthAction } from './ListingStrengthBar';
import { MoreMenu, type MoreMenuItem } from './MoreMenu';
import { photoAt } from '../../../shared/lib/photo-size';

const ACTION =
  'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant px-3.5 text-sm font-bold text-on-surface no-underline cursor-pointer hover:bg-surface-container-low';

interface MyListingCardProps {
  listing: Listing;
  /** Null when the counts could not be read. */
  askedCount: number | null;
  onSaved: (listing: Listing) => void;
  onPhotosChanged: () => void;
  onDeleted: () => void;
}

/** One of the owner's listings, and everything they can do with it. */
export function MyListingCard({
  listing,
  askedCount,
  onSaved,
  onPhotosChanged,
  onDeleted,
}: MyListingCardProps) {
  const [panel, setPanel] = useState<'photos' | 'verify' | null>(null);
  const [copyState, setCopyState] = useState<'' | 'copied' | 'failed'>('');
  const promptId = useId();
  const renewal = renewalDue(listing);
  const status = LISTING_STATUS[listing.status] ?? {
    label: listing.status.replace(/_/g, ' '),
    style: 'bg-slate-100 text-slate-700',
  };
  const price = listing.purpose === 'sale' ? listing.salePricePaise : listing.monthlyRentPaise;
  const isPublic = listing.status === 'published' || listing.status === 'unavailable';
  const isEditable = listing.status !== 'rejected' && listing.status !== 'archived';
  const path = `/properties/${listing.listingCode}`;
  const url = typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
  const toggle = (next: 'photos' | 'verify') => setPanel((open) => (open === next ? null : next));
  const health = listingHealth(listing);
  // Up to two next steps: what is missing from the listing, then the badge.
  // The badge is not scored: it says who owns it, not how complete it is.
  const actions: StrengthAction[] = health
    ? [
        ...health.tips.map((tip) => ({
          key: tip.text,
          text: tip.text,
          // The edit form opens on the step that asks for it.
          button: {
            label: tip.fix === 'photos' ? 'Add photos' : 'Add details',
            to: editListingPath(listing.id, tip.step),
          },
        })),
        ...(!listing.isVerified
          ? [
              {
                key: 'verify',
                text: 'Show buyers you own it: upload proof for the Verified badge.',
                button: { label: 'Get verified', onPress: () => setPanel('verify') },
              },
            ]
          : []),
      ].slice(0, 2)
    : [];

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <Card padding="none" isClipped={false} className="relative p-5 space-y-3">
      <div className="flex gap-4">
        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100 flex items-center justify-center">
          {listing.coverImageUrl ? (
            <img src={photoAt(listing.coverImageUrl, 480)} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <MarketplaceIcon name="camera" className="h-6 w-6 text-slate-400" />
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${status.style}`}>
              {status.label}
            </span>
            {listing.isVerified ? (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Verified
              </span>
            ) : isEditable ? (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900">
                Not verified
              </span>
            ) : null}
          </div>
          <p className="font-heading font-black text-base text-on-surface">
            {isPublic ? (
              <Link to={path} className="hover:underline">
                {listing.title}
              </Link>
            ) : (
              // A draft has no title until a later step of the form gives it one.
              listing.title || 'Untitled draft'
            )}
          </p>
          <p className="text-xs text-on-surface-variant">
            {placeName(listing.localityPublic, listing.city)} ·{' '}
            {price
              ? `${formatINR(price)}${listing.purpose === 'rent' ? ' a month' : ''}`
              : 'No price given'}{' '}
            · posted {new Date(listing.createdAt).toLocaleDateString('en-IN')}
          </p>
          {askedCount !== null && listing.status !== 'rejected' ? (
            <p className="text-xs font-semibold text-on-surface">
              {askedCount === 0 ? (
                'Nobody has contacted you yet'
              ) : (
                <Link
                  to={`/account/leads?listing=${encodeURIComponent(listing.listingCode)}`}
                  className="hover:underline"
                >
                  {askedCount === 1
                    ? '1 person contacted you'
                    : `${askedCount} people contacted you`}
                </Link>
              )}
            </p>
          ) : null}
          {listing.viewCount === undefined ? null : (
            <p className="text-xs text-on-surface-variant">
              {listing.viewCount === 1 ? '1 view' : `${listing.viewCount.toLocaleString('en-IN')} views`}
            </p>
          )}
        </div>
      </div>

      {health ? <ListingStrengthBar health={health} actions={actions} /> : null}

      {/* The reviewer's note is the only thing that says why a listing went. */}
      {listing.status === 'rejected' && listing.reviewerFeedback ? (
        <div role="note" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-900">
          <p className="text-xs font-black uppercase tracking-wider">Why it was taken down</p>
          <p className="mt-1 text-sm font-semibold">{listing.reviewerFeedback}</p>
        </div>
      ) : null}

      {/* The listing's own actions first; the less frequent ones behind More. */}
      {isEditable ? (
        <ListingEditor
          listing={listing}
          onChanged={onSaved}
          onDeleted={onDeleted}
          prompt={(controls) =>
            controls.renew ? (
              <div
                role="status"
                aria-labelledby={promptId}
                className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
              >
                {renewal === 'expired' ? (
                  <div className="space-y-1">
                    <p id={promptId} className="text-sm font-bold text-amber-950">
                      Expired after 60 days
                    </p>
                    <p className="text-sm text-amber-950">
                      Buyers can’t find it. Renew to put it back in search for another 60 days.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p id={promptId} className="text-sm font-bold text-amber-950">
                      Is “{listing.title}” still available?
                    </p>
                    <p className="text-sm text-amber-950">{leavesSearch(listing.expiresAt)}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`${ACTION} border-on-surface bg-on-surface text-white hover:bg-on-surface/90`}
                    disabled={controls.isBusy}
                    onClick={controls.renew.change}
                  >
                    {controls.renew.label}
                  </button>
                  {controls.availability && (
                    <button
                      type="button"
                      className={ACTION}
                      disabled={controls.isBusy}
                      onClick={controls.availability.change}
                    >
                      {listing.purpose === 'sale' ? 'It’s sold' : 'It’s rented'}
                    </button>
                  )}
                </div>
              </div>
            ) : null
          }
          actions={(controls) => (
            <>
              <button
                type="button"
                className={ACTION}
                aria-expanded={panel === 'photos'}
                onClick={() => toggle('photos')}
              >
                <MarketplaceIcon name="camera" className="h-4 w-4" />
                Photos
              </button>
              {isPublic && (
                <Link to={path} className={ACTION}>
                  <MarketplaceIcon name="eye" className="h-4 w-4" />
                  View
                </Link>
              )}
              {listing.status === 'draft' && (
                <Link to={`/properties/post?draft=${encodeURIComponent(listing.id)}`} className={ACTION}>
                  <MarketplaceIcon name="edit" className="h-4 w-4" />
                  Continue posting
                </Link>
              )}
              <MoreMenu
                label="More"
                items={present<MoreMenuItem>([
                    controls.availability && {
                      key: 'availability',
                      label: controls.availability.label,
                      onSelect: controls.availability.change,
                      isDisabled: controls.isBusy,
                    },
                    controls.pause && {
                      key: 'pause',
                      label: controls.pause.label,
                      onSelect: controls.pause.change,
                      isDisabled: controls.isBusy,
                    },
                    !listing.isVerified && { key: 'verify', label: 'Get verified', onSelect: () => setPanel('verify') },
                    listing.status === 'published' && {
                      key: 'whatsapp',
                      label: 'Share on WhatsApp',
                      href: `https://wa.me/?text=${encodeURIComponent(`${listing.title} — ${url}`)}`,
                    },
                    listing.status === 'published' && { key: 'copy', label: 'Copy link', onSelect: () => void copyLink() },
                    controls.startDelete && {
                      key: 'delete',
                      label: 'Delete',
                      onSelect: controls.startDelete,
                      isDanger: true,
                      isDisabled: controls.isBusy,
                    },
                ])}
              />
            </>
          )}
        />
      ) : isPublic ? (
        <div className="flex flex-wrap gap-2">
          <Link to={path} className={ACTION}>
            <MarketplaceIcon name="eye" className="h-4 w-4" />
            View
          </Link>
        </div>
      ) : (
        <PostAgainButton listing={listing} />
      )}
      <p role="status" className="text-xs font-semibold text-on-surface-variant">
        {copyState === 'copied'
          ? 'Link copied.'
          : copyState === 'failed'
            ? `Could not copy. The link is ${url}`
            : ''}
      </p>

      {panel === 'photos' && (
        <ListingPhotoManager
          listingId={listing.id}
          title={listing.title}
          propertyType={listing.propertyType}
          onChanged={onPhotosChanged}
        />
      )}
      {panel === 'verify' && (
        <div className="rounded-xl border border-outline-variant p-4 space-y-2">
          <p className="text-sm text-on-surface-variant">
            Upload a document showing you own it, such as a sale deed or a tax receipt. Only our
            team sees it; once checked, the listing gets the Verified badge.
          </p>
          <ListingDocuments listingId={listing.id} />
        </div>
      )}
    </Card>
  );
}

/**
 * When a live listing in its last week leaves search. The daily job can run
 * hours after the date passes; until then it is still live, so say "now"
 * rather than name a day already gone.
 */
function leavesSearch(expiresAt: string | null | undefined): string {
  const at = new Date(expiresAt ?? '');
  if (!(at.getTime() > Date.now())) return 'It’s due to leave search now unless you keep it live.';
  const day = at.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  return `It leaves search on ${day} unless you keep it live.`;
}

/** The items whose condition held: `[cond && item, …]` without the falses. */
function present<T>(items: Array<T | false | undefined>): T[] {
  return items.filter((item): item is T => Boolean(item));
}
