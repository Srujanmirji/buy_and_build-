import { useState } from 'react';
import { Link } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatINR } from '@buybuild/utils/formatters';
import { ListingDocuments } from '../../../shared/components/ListingDocuments';
import { ListingEditor } from '../../../shared/components/ListingEditor';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { placeName } from '../../../shared/lib/place-name';
import { listingHealth } from '../listing-health';
import { LISTING_STATUS } from '../listing-status';
import { ListingPhotoManager } from './ListingPhotoManager';
import { ListingStrengthBar, type StrengthAction } from './ListingStrengthBar';
import { MoreMenu, type MoreMenuItem } from './MoreMenu';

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
          button:
            tip.fix === 'photos'
              ? { label: 'Add photos', onPress: () => setPanel('photos') }
              : undefined,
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
    <Card padding="none" isClipped={false} className="p-5 space-y-3">
      <div className="flex gap-4">
        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100 flex items-center justify-center">
          {listing.coverImageUrl ? (
            <img src={listing.coverImageUrl} alt="" className="h-full w-full object-cover" />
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
              listing.title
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
                'Nobody has asked for your number yet'
              ) : (
                <Link
                  to={`/account/leads?listing=${encodeURIComponent(listing.listingCode)}`}
                  className="hover:underline"
                >
                  {askedCount === 1
                    ? '1 person asked for your number'
                    : `${askedCount} people asked for your number`}
                </Link>
              )}
            </p>
          ) : null}
        </div>
      </div>

      {health ? <ListingStrengthBar health={health} actions={actions} /> : null}

      {/* The reviewer's note is the only thing that says why a listing went. */}
      {listing.status === 'rejected' && listing.reviewerFeedback ? (
        <p className="text-xs font-bold text-rose-900 bg-rose-50 border border-rose-200 rounded-lg p-3">
          Taken down: {listing.reviewerFeedback}
        </p>
      ) : null}

      {/* The listing's own actions first; the less frequent ones behind More. */}
      {isEditable ? (
        <ListingEditor
          listing={listing}
          onChanged={onSaved}
          onDeleted={onDeleted}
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
              <MoreMenu
                label="More"
                items={
                  [
                    ...(controls.availability
                      ? [
                          {
                            key: 'availability',
                            label: controls.availability.label,
                            onSelect: controls.availability.change,
                            isDisabled: controls.isBusy,
                          },
                        ]
                      : []),
                    ...(controls.pause
                      ? [
                          {
                            key: 'pause',
                            label: controls.pause.label,
                            onSelect: controls.pause.change,
                            isDisabled: controls.isBusy,
                          },
                        ]
                      : []),
                    ...(listing.isVerified
                      ? []
                      : [
                          {
                            key: 'verify',
                            label: 'Get verified',
                            onSelect: () => setPanel('verify'),
                          },
                        ]),
                    ...(listing.status === 'published'
                      ? [
                          {
                            key: 'whatsapp',
                            label: 'Share on WhatsApp',
                            href: `https://wa.me/?text=${encodeURIComponent(`${listing.title} — ${url}`)}`,
                          },
                          { key: 'copy', label: 'Copy link', onSelect: () => void copyLink() },
                        ]
                      : []),
                    ...(controls.startDelete
                      ? [
                          {
                            key: 'delete',
                            label: 'Delete',
                            onSelect: controls.startDelete,
                            isDanger: true,
                            isDisabled: controls.isBusy,
                          },
                        ]
                      : []),
                  ] satisfies MoreMenuItem[]
                }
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
      ) : null}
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
