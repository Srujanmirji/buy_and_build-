import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  availabilityLabel,
  estimateEmi,
} from '../../../shared/lib/emi';
import { formatArea, formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { ReportListing } from './ReportListing';
import { ListingGallery } from './ListingGallery';
import { PropertyCard } from './PropertyCard';
import { ShortlistButton } from '../../../shared/components/ShortlistButton';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { LAND_TYPES, humanise, listingFacts, ratePerSqft } from '../listing-facts';
import { placeName } from '../../../shared/lib/place-name';

/**
 * The detail page for a listing that came from the database.
 *
 * The older, richer detail page is driven by two hand-written fixtures keyed by
 * slug, so a real listing code matched nothing and every card on the
 * marketplace led to a redirect. This renders what the public API actually
 * returns — which is deliberately less: no seller name, no phone, no exact
 * address. Contact goes through sign-in rather than being printed here.
 */
interface PublicListingDetailProps {
  listing: PublicListing;
  /** Live listings like this one; none means the section is left out. */
  similar?: PublicListing[];
}

export function PublicListingDetail({ listing, similar = [] }: PublicListingDetailProps) {
  const isSale = listing.purpose === 'sale';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const closedWord = isSale ? 'sold' : 'rented';
  const isLand = LAND_TYPES.has(listing.propertyType);
  // Land is priced and compared by its plot; a building by its built-up area.
  const areaSqft = isLand ? listing.plotAreaSqft : listing.builtUpAreaSqft;
  const perSqft = ratePerSqft(listing);
  const emi = isSale ? estimateEmi(pricePaise, listing.propertyType) : null;
  const available = isSale ? null : availabilityLabel(listing.availableFrom);
  const facts = listingFacts(listing);
  const amenities = listing.amenities ?? [];
  // The single-listing read sends every photo; fall back to the cover alone.
  const photos =
    listing.photos ?? (listing.coverImageUrl ? [{ id: 'cover', url: listing.coverImageUrl }] : []);

  return (
    <div className="bg-surface min-h-screen" data-testid="property-detail-page">
      <div className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link to="/properties" className="text-xs font-bold text-on-surface-variant hover:underline">
          ← Back to properties
        </Link>

        <ListingGallery title={listing.title} photos={photos} />

        {/* A listing the poster has closed keeps its page — people have shared
            this URL and search engines have indexed it — but it says plainly
            that the property is gone, and offers no contact to chase. */}
        {!listing.isAvailable && (
          <p
            role="status"
            className="mt-6 rounded-2xl border border-outline-variant bg-surface-container px-5 py-4 text-sm font-bold text-on-surface"
          >
            This property has been {closedWord}. It is no longer listed, and the owner is not
            taking enquiries.{' '}
            <Link to="/properties" className="underline">
              See what else is available
            </Link>
            .
          </p>
        )}

        <div className="flex flex-wrap items-start justify-between gap-4 mt-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {listing.listingCode}
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                {listing.purpose === 'sale' ? 'For sale' : 'For rent'}
              </span>
              {listing.isVerified && (
                <span
                  className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800"
                  // A badge that does not say what it checked is decoration.
                  // Our team cannot grant this without opening a document.
                  title="Our team has seen a document showing who owns this property"
                >
                  Verified
                </span>
              )}
            </div>
            <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-2">
              {listing.title}
            </h1>
            {listing.isVerified && (
              <p className="text-xs font-bold text-emerald-900 mt-1.5">
                Ownership checked: our team has seen a document showing who owns this property.
              </p>
            )}
            <p className="text-sm text-on-surface-variant font-semibold mt-1">
              <MarketplaceIcon name="pin" className="inline h-3.5 w-3.5 align-text-bottom" /> {placeName(listing.localityPublic, listing.city)}, {listing.state}
              {listing.pincode ? ` — ${listing.pincode}` : ''}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <span className="block font-heading font-black text-3xl text-on-surface">
              {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
              {!isSale && pricePaise ? <span className="text-base font-bold text-on-surface-variant"> /month</span> : null}
            </span>
            {pricePaise && listing.isPriceNegotiable ? (
              <span className="text-xs font-bold text-on-surface-variant">Negotiable</span>
            ) : null}
            {listing.isAvailable && (
              <div className="mt-2">
                <ShortlistButton listingCode={listing.listingCode} title={listing.title} variant="inline" />
              </div>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
          <Fact label="Type" value={humanise(listing.propertyType)} />
          <Fact
            label={isLand ? 'Plot area' : 'Built-up area'}
            value={areaSqft ? formatArea(areaSqft) : '—'}
          />
          {/* A plot has no rooms; two dashes would only look like missing data. */}
          {!isLand && (
            <>
              <Fact label="Bedrooms" value={listing.bedrooms == null ? '—' : `${listing.bedrooms}`} />
              <Fact label="Bathrooms" value={listing.bathrooms == null ? '—' : `${listing.bathrooms}`} />
            </>
          )}
        </dl>

        {facts.length > 0 && (
          <section aria-labelledby="listing-details" className="mt-6">
            <h2 id="listing-details" className="font-heading font-black text-base text-on-surface">
              Property details
            </h2>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
              {facts.map((fact) => (
                <Fact key={fact.label} label={fact.label} value={fact.value} />
              ))}
            </dl>
          </section>
        )}

        {/* What it costs, in the terms each kind of reader thinks in: a buyer
            in rate and monthly outgoings, a tenant in move-in money and dates.
            Only what the poster gave; nothing is filled in. */}
        {isSale ? (
          (perSqft !== null || emi) && (
            <section aria-labelledby="listing-costs" className="mt-6">
              <h2 id="listing-costs" className="font-heading font-black text-base text-on-surface">
                What it costs
              </h2>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                {perSqft !== null && (
                  <Fact label="Price per sq ft" value={`₹${perSqft.toLocaleString('en-IN')}`} />
                )}
                {emi && <Fact label="Estimated EMI" value={`${formatINR(emi.emiPaise)}/month`} />}
              </dl>
              {emi && (
                <p className="text-xs text-on-surface-variant font-semibold mt-2 max-w-prose">
                  An estimate, not a loan offer: a {formatPropertyPrice(emi.loanPaise)} loan —{' '}
                  {Math.round(emi.loanToValue * 100)}% of the price, the most the RBI lets a bank
                  lend on a home at this price — at {EMI_ASSUMED_ANNUAL_RATE_PERCENT}% a year over{' '}
                  {EMI_ASSUMED_YEARS} years. Your lender’s rate decides the real figure.
                </p>
              )}
            </section>
          )
        ) : (
          (listing.securityDepositPaise || listing.maintenancePaise || available) && (
            <section aria-labelledby="listing-costs" className="mt-6">
              <h2 id="listing-costs" className="font-heading font-black text-base text-on-surface">
                Moving in
              </h2>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                {listing.securityDepositPaise ? (
                  <Fact label="Deposit" value={formatPropertyPrice(listing.securityDepositPaise)} />
                ) : null}
                {listing.maintenancePaise ? (
                  <Fact label="Maintenance" value={`${formatINR(listing.maintenancePaise)}/month`} />
                ) : null}
                {available && <Fact label="Available" value={available} />}
              </dl>
            </section>
          )
        )}

        {listing.description && (
          <Card padding="none" className="p-5 mt-6">
            <h2 className="font-heading font-black text-base text-on-surface">About this property</h2>
            <p className="text-sm text-on-surface-variant mt-2 leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>
          </Card>
        )}

        {amenities.length > 0 && (
          <section aria-labelledby="listing-amenities" className="mt-6">
            <h2 id="listing-amenities" className="font-heading font-black text-base text-on-surface">
              Amenities
            </h2>
            <ul className="flex flex-wrap gap-2 mt-3">
              {amenities.map((amenity) => (
                <li
                  key={amenity}
                  className="rounded-full border border-outline-variant px-3 py-1 text-xs font-bold text-on-surface"
                >
                  {humanise(amenity)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {listing.isAvailable && (
          <RevealContactCard
            subjectType="listing"
            subjectCode={listing.listingCode}
            redirectTo={`/properties/${listing.listingCode}#contact`}
            heading="Contact the seller"
            signInPrompt={`Sign in to see the ${listing.listedBy ?? 'seller'}'s number`}
            sharesWith={listing.listedBy ?? 'seller'}
          />
        )}

        <ReportListing listingCode={listing.listingCode} />

        {similar.length > 0 && (
          <section aria-labelledby="similar-listings" className="mt-10">
            <h2 id="similar-listings" className="font-heading font-black text-lg text-on-surface">
              {listing.isAvailable ? 'Similar properties' : 'Still available nearby'}
            </h2>
            <div className="property-card-grid mt-3">
              {similar.map((item) => (
                <PropertyCard key={item.listingCode} listing={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-outline-variant p-3">
      <dt className="text-[10px] font-bold text-on-surface-variant uppercase">{label}</dt>
      <dd className="text-sm font-black text-on-surface mt-0.5">{value}</dd>
    </div>
  );
}
