import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { availabilityLabel, estimateEmi } from '../../../shared/lib/emi';
import { formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import { PropertyIcon } from './PropertyIcon';
import { SellerVerificationBadge } from './SellerVerificationBadge';
import { CompareButton } from './CompareButton';
import { ShortlistButton } from '../../../shared/components/ShortlistButton';
import { pgSummary, ratePerSqft } from '../listing-facts';
import { cardBadges, headlineArea } from '../listing-details';
import { placeName } from '../../../shared/lib/place-name';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';
import { photoAt } from '../../../shared/lib/photo-size';
import { useCardPrefetch } from '../../../shared/lib/use-link-prefetch';

/**
 * One listing on the marketplace, from the server.
 *
 * A buyer and a tenant ask different questions, so the card answers each. A
 * sale is weighed by its rate and what it costs a month to own; a rental by
 * what it costs to move in and when.
 */
interface PropertyCardProps {
  listing: PublicListing;
  /** Set for the cards in view as the page opens, so their photo is not put off. */
  isFirstScreen?: boolean;
}

const FURNISHING_LABEL: Record<string, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Furnished',
};

export function PropertyCard({ listing, isFirstScreen }: PropertyCardProps) {
  const href = `/properties/${listing.listingCode}`;
  const isSale = listing.purpose === 'sale';
  const isPg = listing.propertyType === 'pg';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const perSqft = ratePerSqft(listing);
  const emi = isSale ? estimateEmi(pricePaise, listing.propertyType) : null;
  const available = isSale ? null : availabilityLabel(listing.availableFrom);
  const furnishing = listing.furnishing ? FURNISHING_LABEL[listing.furnishing] : undefined;
  const area = headlineArea(listing, true);
  const badges = cardBadges(listing);
  const prefetch = useCardPrefetch();

  return (
    <article className="property-card">
      <div className="property-card-photo">
        <Link to={href} prefetch={prefetch} tabIndex={-1} aria-hidden="true">
          {listing.coverImageUrl ? (
            <img
              src={photoAt(listing.coverImageUrl, 480)}
              alt=""
              loading={isFirstScreen ? 'eager' : 'lazy'}
            />
          ) : (
            // A listing with no photo yet still belongs on the page — but not
            // behind a stock photo that pretends to be it.
            <span className="property-card-placeholder">
              <PropertyIcon name={isSale ? 'home' : 'key'} />
              No photo yet
            </span>
          )}
        </Link>
        <span className="property-card-status">For {isSale ? 'sale' : 'rent'}</span>
        <ShortlistButton listingCode={listing.listingCode} title={listing.title} />
      </div>
      <div className="property-card-body">
        <strong className="property-price">
          {isPg && pricePaise ? <small>From </small> : null}
          {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
          {!isSale && pricePaise ? <small>{isPg ? '/bed a month' : '/month'}</small> : null}
        </strong>
        <span className="property-card-costs">
          {perSqft !== null && <span>₹{perSqft.toLocaleString('en-IN')} / sq.ft</span>}
          {/* "Est." here, the assumptions on the listing page: arithmetic, not a lender's offer. */}
          {emi && <span>Est. EMI {formatINR(emi.emiPaise)}/mo</span>}
          {isPg ? <span>{pgSummary(listing)}</span> : null}
          {!isSale && listing.securityDepositPaise ? (
            <span>Deposit {formatPropertyPrice(listing.securityDepositPaise)}</span>
          ) : null}
        </span>
        <h3>
          <Link to={href} prefetch={prefetch}>{listing.title}</Link>
        </h3>
        <p>
          <PropertyIcon name="pin" />
          {placeName(listing.localityPublic, listing.city)}
        </p>
        <SellerVerificationBadge listing={listing} />
        <div className="property-card-specs">
          {/* A tenant weighs rooms and furnishing; area would invite rent per square foot. */}
          {(isSale || LAND_TYPES.has(listing.propertyType)) && area ? (
            <span>
              <PropertyIcon name="area" />
              {area}
            </span>
          ) : null}
          {listing.bedrooms != null && (
            <span>
              <PropertyIcon name="bed" />
              {listing.bedrooms} BHK
            </span>
          )}
          {!isSale && furnishing && <span>{furnishing}</span>}
          {available && (
            <span>
              <PropertyIcon name="clock" />
              {available}
            </span>
          )}
        </div>
        {badges.length > 0 && (
          <ul className="property-card-tags" aria-label="Key facts">
            {badges.map((badge) => (
              <li key={badge}>{badge}</li>
            ))}
          </ul>
        )}
        <div className="property-card-foot">
          {listing.isVerified ? (
            <span className="property-card-verification">
              <PropertyIcon name="shield" />
              Verified listing
            </span>
          ) : (
            <span />
          )}
          <CompareButton listingCode={listing.listingCode} title={listing.title} />
        </div>
      </div>
    </article>
  );
}
