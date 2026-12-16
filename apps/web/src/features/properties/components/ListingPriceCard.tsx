import { useState } from 'react';
import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, formatPropertyPrice, listedAreaSqft } from '@buybuild/utils/formatters';
import {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  availabilityLabel,
  estimateEmi,
} from '../../../shared/lib/emi';
import { placeName } from '../../../shared/lib/place-name';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { ShortlistButton } from '../../../shared/components/ShortlistButton';
import { SellerVerificationBadge } from './SellerVerificationBadge';
import { areaText } from '../listing-area';
import { furnishingLabel, humanise, parkingLabel, ratePerSqft, rentUnit } from '../listing-facts';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';

const LISTED_BY: Record<string, string> = { owner: 'Owner', agent: 'Agent', builder: 'Builder' };

/** "Member since Aug 2026", in India's time zone so server and browser agree. */
export function memberSince(iso: string): string {
  return `Member since ${new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}`;
}

/** "31 Oct 2026", the same on the server and in the browser. */
export function postedOn(iso: string | null | undefined): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/** "Ground (out of 1)", "3rd (out of 7)", or null when the poster did not say. */
function floorTile(floor: number | null | undefined, total: number | null | undefined): string | null {
  if (floor == null) return null;
  const at = floor === 0 ? 'Ground' : `Floor ${floor}`;
  return total ? `${at} (out of ${total})` : at;
}

interface SpecTile {
  icon: MarketplaceIconName;
  value: string;
  label: string;
}

/** The facts a renter or buyer scans first, each only when the poster gave it. */
function specTiles(listing: PublicListing): SpecTile[] {
  const isLand = LAND_TYPES.has(listing.propertyType);
  const area = isLand ? listing.plotAreaSqft : listedAreaSqft(listing);
  // Named for the area actually shown: built-up when given, else super built-up, else carpet.
  const areaLabel = isLand
    ? 'Plot area'
    : listing.builtUpAreaSqft
      ? 'Built-up area'
      : listing.superBuiltUpAreaSqft
        ? 'Super built-up area'
        : 'Carpet area';
  const security = listing.hasGatedSecurity;
  const candidates: Array<SpecTile | null> = [
    area ? { icon: 'ruler', value: areaText(area, listing), label: areaLabel } : null,
    listing.bedrooms != null && !isLand
      ? { icon: 'home', value: `${listing.bedrooms}`, label: listing.bedrooms === 1 ? 'Bedroom' : 'Bedrooms' }
      : null,
    listing.bathrooms != null && !isLand
      ? { icon: 'droplet', value: `${listing.bathrooms}`, label: listing.bathrooms === 1 ? 'Bathroom' : 'Bathrooms' }
      : null,
    listing.furnishing ? { icon: 'box', value: furnishingLabel(listing.furnishing) ?? '', label: 'Furnishing' } : null,
    listing.propertyFloor != null
      ? { icon: 'building', value: floorTile(listing.propertyFloor, listing.totalFloors) ?? '', label: 'Floor' }
      : null,
    listing.facing ? { icon: 'compass', value: humanise(listing.facing), label: 'Facing' } : null,
    listing.parking ? { icon: 'key', value: parkingLabel(listing.parking) ?? '', label: 'Parking' } : null,
    security == null ? null : { icon: 'shield', value: security ? 'Gated' : 'Not gated', label: 'Security' },
    // A closed listing is not available, whatever date it was given.
    listing.purpose === 'rent' && listing.isAvailable && availabilityLabel(listing.availableFrom)
      ? { icon: 'calendar', value: availabilityLabel(listing.availableFrom) ?? '', label: 'Availability' }
      : null,
  ];
  return candidates.filter((tile): tile is SpecTile => tile !== null);
}

/**
 * The top of the sidebar: what the listing is, where, what it costs and its
 * headline facts, read in one glance beside the photos.
 */
export function ListingPriceCard({ listing }: { listing: PublicListing }) {
  const isSale = listing.purpose === 'sale';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const perSqft = ratePerSqft(listing);
  const emi = isSale ? estimateEmi(pricePaise, listing.propertyType) : null;
  const listedBy = listing.listedBy ? LISTED_BY[listing.listedBy] : null;
  const posted = postedOn(listing.publishedAt);
  const tiles = specTiles(listing);

  return (
    <section aria-labelledby="listing-title" className="property-detail-card property-overview">
      <div className="property-overview-badges">
        <span>{isSale ? 'For sale' : 'For rent'}</span>
        <SellerVerificationBadge listing={listing} />
        {listing.isVerified && (
          // A badge that does not say what it checked is decoration.
          <span data-tone="verified" title="Our team has seen a document showing who owns this property">
            <MarketplaceIcon name="check" className="h-3.5 w-3.5" />
            Ownership verified
          </span>
        )}
      </div>
      <h1 id="listing-title">{listing.title}</h1>
      <p className="property-overview-place">
        <MarketplaceIcon name="pin" className="h-4 w-4 shrink-0" />
        {placeName(listing.localityPublic, listing.city)}, {listing.state}
        {listing.pincode ? ` – ${listing.pincode}` : ''}
      </p>
      {listing.isVerified && (
        <p className="property-overview-note">
          Ownership checked: our team has seen a document showing who owns this property.
        </p>
      )}

      <div className="property-overview-price">
        <p>
          <strong>
            {listing.propertyType === 'pg' && pricePaise ? 'From ' : ''}
            {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
          </strong>
          {!isSale && pricePaise ? <span>{rentUnit(listing)}</span> : null}
          {pricePaise && listing.isPriceNegotiable ? <small>Negotiable</small> : null}
          {pricePaise && listing.isAllInclusivePrice ? <small>All inclusive</small> : null}
          {pricePaise && listing.isTaxExcluded ? <small>+ taxes and govt charges</small> : null}
        </p>
        {!isSale && listing.securityDepositPaise ? (
          <p className="property-overview-deposit">
            <span>Deposit</span>
            <strong>{formatPropertyPrice(listing.securityDepositPaise)}</strong>
          </p>
        ) : null}
        {isSale && perSqft !== null ? (
          <p className="property-overview-deposit">
            <span>Per sq ft</span>
            <strong>₹{perSqft.toLocaleString('en-IN')}</strong>
          </p>
        ) : null}
      </div>
      {!isSale && listing.maintenancePaise ? (
        <p className="property-overview-note">
          Maintenance <strong>{formatINR(listing.maintenancePaise)}/month</strong>
          {listing.isMaintenanceIncluded ? ', included in rent' : ''}
        </p>
      ) : null}
      {emi && (
        <>
          <p className="property-overview-note">
            Estimated EMI <strong>{formatINR(emi.emiPaise)}/month</strong>
          </p>
          <p className="property-overview-note">
            An estimate, not a loan offer: a {formatPropertyPrice(emi.loanPaise)} loan —{' '}
            {Math.round(emi.loanToValue * 100)}% of the price, the most the RBI lets a bank lend on a home at
            this price — at {EMI_ASSUMED_ANNUAL_RATE_PERCENT}% a year over {EMI_ASSUMED_YEARS} years. Your
            lender’s rate decides the real figure.
          </p>
        </>
      )}

      {tiles.length > 0 && (
        <dl className="property-spec-tiles">
          {tiles.map((tile) => (
            <div key={tile.label}>
              <MarketplaceIcon name={tile.icon} className="h-5 w-5" />
              <dt>{tile.label}</dt>
              <dd>{tile.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(listedBy || posted) && (
        <p className="property-overview-meta">
          {listedBy && (
            <span>
              <MarketplaceIcon name="user" className="h-4 w-4" />
              Listed by {listedBy.toLowerCase()}
            </span>
          )}
          {posted && (
            <span>
              <MarketplaceIcon name="calendar" className="h-4 w-4" />
              Posted on {posted}
            </span>
          )}
        </p>
      )}
    </section>
  );
}

/**
 * Who to contact, without saying who they are: the public API sends no name
 * and no number, so this card names the role only. The number arrives
 * through the reveal flow, never in these props.
 */
export function ListingSellerCard({ listing, isMine = false }: { listing: PublicListing; isMine?: boolean }) {
  const role = listing.listedBy ?? 'owner';
  const roleName = LISTED_BY[role] ?? 'Owner';

  // The poster looking at their own page: nothing to reveal, something to manage.
  if (isMine) {
    return (
      <section id="contact" aria-label="Your listing" className="property-detail-card property-seller">
        <div className="property-seller-who">
          <span aria-hidden="true" className="property-seller-avatar">
            <MarketplaceIcon name="user" className="h-6 w-6" />
          </span>
          <div>
            <p className="property-seller-name">Your listing</p>
            <SellerVerificationBadge listing={listing} />
          </div>
        </div>
        <p className="property-seller-closed">
          This is how buyers see it. They contact you from this card.
        </p>
        <Link to="/account/listings" className="property-cta mt-3 w-full">
          Manage your listing
        </Link>
      </section>
    );
  }

  return (
    <section aria-label={`Contact the ${role}`} className="property-detail-card property-seller">
      <div className="property-seller-who">
        <span aria-hidden="true" className="property-seller-avatar">
          <MarketplaceIcon name="user" className="h-6 w-6" />
        </span>
        <div>
          <p className="property-seller-name">{listing.sellerName ?? roleName}</p>
          {listing.sellerSince && (
            <p className="property-seller-role">{memberSince(listing.sellerSince)}</p>
          )}
          <SellerVerificationBadge listing={listing} />
        </div>
      </div>

      {listing.isAvailable ? (
        <RevealContactCard
          variant="inline"
          subjectType="listing"
          subjectCode={listing.listingCode}
          redirectTo={`/properties/${listing.listingCode}#contact`}
          heading={`Contact the ${role}`}
          signInPrompt="Reveal contact number"
          sharesWith={role}
        />
      ) : (
        <p className="property-seller-closed">This listing is closed and not taking enquiries.</p>
      )}

      {listing.isAvailable && listing.shareWithAgents === false && (
        <p className="property-seller-role">Owner prefers no agents.</p>
      )}

      {listing.isAvailable && (
        <ul className="property-seller-tips" aria-label={`When you call the ${role}`}>
          <li>
            <MarketplaceIcon name="phone" className="h-4 w-4" />
            Check it is still available before planning a visit.
          </li>
          <li>
            <MarketplaceIcon name="message" className="h-4 w-4" />
            Ask about {listing.purpose === 'rent' ? 'rent, deposit, maintenance and move-in date' : 'price, paperwork and possession'}.
          </li>
          <li>
            <MarketplaceIcon name="alert" className="h-4 w-4" />
            Never pay a token or visit fee before you have seen the property.
          </li>
        </ul>
      )}
    </section>
  );
}

/**
 * Under the overview: a way to the contact card, which sits further down
 * on a phone and beside the sections on a wide screen, plus save and share.
 */
export function ListingQuickActions({ listing, isMine = false }: { listing: PublicListing; isMine?: boolean }) {
  return (
    <div className="property-quick-actions">
      {isMine && (
        <Link to="/account/listings" className="property-cta">
          Manage listing
        </Link>
      )}
      {listing.isAvailable && !isMine && (
        <>
          <a href="#contact" className="property-cta">
            <MarketplaceIcon name="phone" className="h-4 w-4" />
            Contact {humanise(listing.listedBy ?? 'owner')}
          </a>
          <ShortlistButton listingCode={listing.listingCode} title={listing.title} variant="inline" />
        </>
      )}
      <ShareButton title={listing.title} />
    </div>
  );
}

function ShareButton({ title }: { title: string }) {
  const [note, setNote] = useState('');

  const share = async () => {
    const url = window.location.href;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNote('Link copied');
    } catch (cause) {
      // Closing the share sheet is not a failure.
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setNote('Could not share. Copy the link from the address bar.');
    }
  };

  return (
    <>
      <button type="button" onClick={() => void share()} className="property-compare-button">
        <MarketplaceIcon name="arrow" className="h-4 w-4 -rotate-45" />
        Share
      </button>
      <span aria-live="polite" className="property-seller-note">
        {note}
      </span>
    </>
  );
}
