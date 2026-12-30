import { Link } from 'react-router';
import type { ReactNode } from 'react';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { ShortlistButton } from '../../../shared/components/ShortlistButton';
import { placeName } from '../../../shared/lib/place-name';
import {
  floorLabel,
  furnishingLabel,
  humanise,
  mealsLabel,
  parkingLabel,
  pgForLabel,
  propertyTypeLabel,
  sharingLabel,
} from '../listing-facts';
import { cardBadges, headlineArea } from '../listing-details';
import { PropertyIcon } from './PropertyIcon';
import { SellerVerificationBadge } from './SellerVerificationBadge';
import { photoAt } from '../../../shared/lib/photo-size';
import { useCardPrefetch } from '../../../shared/lib/use-link-prefetch';

type IconName = Parameters<typeof PropertyIcon>[0]['name'];

/** What each listed-by role is called on a card and its contact button. */
const POSTER = { owner: 'Owner', agent: 'Agent', builder: 'Builder' } as const;

interface Spec {
  icon: IconName;
  label: string;
  value: string | null;
}

/**
 * One listing as a wide row: photo, the facts a tenant or buyer compares, then
 * who posted it and how to reach them.
 *
 * The same six facts sit in the same places on every card, with a dash where
 * the poster left one out, so rows can be compared down the page.
 *
 * Contact happens on the listing page, where sign-in, the free-reveal limit and
 * the poster's own settings decide whether a number is shown; no number is in
 * the search results at all.
 */
export function PropertyListCard({
  listing,
  isFirstScreen,
}: {
  listing: PublicListing;
  /** Set for the cards in view as the page opens, so their photo is not put off. */
  isFirstScreen?: boolean;
}) {
  const href = `/properties/${listing.listingCode}`;
  const isSale = listing.purpose === 'sale';
  const isPg = listing.propertyType === 'pg';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const poster = POSTER[listing.listedBy ?? 'owner'];
  const place = placeName(listing.localityPublic, listing.city);
  const bhk = listing.bedrooms != null ? `${listing.bedrooms} BHK` : null;
  const badges = cardBadges(listing);
  const baths = listing.bathrooms ? `${listing.bathrooms} Bath` : null;
  const prefetch = useCardPrefetch();

  // A PG is beds, food and who it takes, not BHK and floor area.
  const pgSpecs: Spec[] = [
    { icon: 'bed', label: 'Rooms', value: (listing.pgRoomOptions ?? []).map((room) => sharingLabel(room.sharing)).join(', ') || null },
    { icon: 'user', label: 'For', value: pgForLabel(listing.pgFor) },
    { icon: 'home', label: 'Meals', value: mealsLabel(listing.meals ?? []) },
  ];
  const specs: Spec[] = isPg ? pgSpecs : [
    { icon: 'bed', label: 'Config', value: [bhk, baths].filter(Boolean).join(' + ') || null },
    {
      icon: 'area',
      label: 'Area',
      value: headlineArea(listing, true),
    },
    { icon: 'home', label: 'Furnishing', value: furnishingLabel(listing.furnishing) },
    {
      icon: 'arrow',
      label: 'Facing',
      value: listing.facing ? `${humanise(listing.facing)} facing` : null,
    },
    {
      icon: 'building',
      label: 'Floor',
      value: floorLabel(listing.propertyFloor, listing.totalFloors),
    },
    { icon: 'key', label: 'Parking', value: parkingLabel(listing.parking) },
  ];

  return (
    <article className="property-row-card">
      <div className="property-row-photo">
        <Link to={href} prefetch={prefetch} tabIndex={-1} aria-hidden="true">
          {listing.coverImageUrl ? (
            <img src={photoAt(listing.coverImageUrl, 480)} alt="" loading={isFirstScreen ? 'eager' : 'lazy'} />
          ) : (
            <span className="property-card-placeholder">
              <PropertyIcon name={isSale ? 'home' : 'key'} />
              No photo yet
            </span>
          )}
        </Link>
        <ShortlistButton listingCode={listing.listingCode} title={listing.title} />
      </div>

      <div className="property-row-body">
        <div className="property-row-head">
          <div>
            <h3>
              <Link to={href} prefetch={prefetch}>{listing.title}</Link>
            </h3>
            <p>
              {propertyTypeLabel(listing.propertyType)} for {isSale ? 'sale' : 'rent'} in {place}
            </p>
          </div>
          <Link className="property-row-map" to={`${href}#locality`}>
            <PropertyIcon name="pin" />
            See on map
          </Link>
        </div>

        <strong className="property-row-price">
          {isPg && pricePaise ? <small>From </small> : null}
          {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
          {!isSale && pricePaise ? <small>{isPg ? ' / bed a month' : ' / month'}</small> : null}
        </strong>

        {badges.length > 0 && (
          <ul className="property-card-tags" aria-label="Key facts">
            {badges.map((badge) => (
              <li key={badge}>{badge}</li>
            ))}
          </ul>
        )}

        <dl className="property-row-specs">
          {specs.map((spec) => (
            <SpecItem key={spec.label} icon={spec.icon} label={spec.label}>
              {spec.value ?? <span aria-label="Not stated">—</span>}
            </SpecItem>
          ))}
        </dl>

        <div className="property-row-foot">
          <p className="property-row-poster">
            <SellerVerificationBadge listing={listing} />
            {/* The property's paperwork, not the seller: a separate check. */}
            {listing.isVerified && (
              <span className="property-row-verified">
                <PropertyIcon name="shield" />
                Verified listing
              </span>
            )}
          </p>
          <div className="property-row-actions">
            <Link className="property-outline-button" to={`${href}#listing-title`}>
              <PropertyIcon name="phone" />
              View number
            </Link>
            <Link className="property-primary-button" to={`${href}#listing-title`}>
              Contact {poster}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function SpecItem({
  icon,
  label,
  children,
}: {
  icon: IconName;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <PropertyIcon name={icon} />
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
