import { useEffect } from 'react';
import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';
import { ReportListing } from './ReportListing';
import { ListingGallery } from './ListingGallery';
import { CompareButton } from './CompareButton';
import { RECENTLY_VIEWED, readList, withFirst, writeList } from '../browser-lists';
import { propertyUrl } from '../property-search';
import { ListingPriceCard } from './ListingPriceCard';
import { PropertyCard } from './PropertyCard';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { LAND_TYPES, houseRules, humanise, listingFacts } from '../listing-facts';
import { placeName } from '../../../shared/lib/place-name';

/**
 * The detail page for a listing that came from the database.
 *
 * It renders what the public API returns, which is deliberately less than a
 * listing holds: no seller name, no phone, no exact address. Contact goes
 * through sign-in rather than being printed here.
 *
 * Two columns on a wide screen: the listing on the left, and on the right the
 * price, save and contact, which stay in view while the buyer reads. On a
 * phone the same card follows the details, and a bar at the bottom of the
 * screen keeps the price and a way to contact in reach.
 */
interface PublicListingDetailProps {
  listing: PublicListing;
  /** Live listings like this one; none means the section is left out. */
  similar?: PublicListing[];
}

export function PublicListingDetail({ listing, similar = [] }: PublicListingDetailProps) {
  // Remembered in this browser for the landing page's "Recently viewed".
  useEffect(() => {
    writeList(
      RECENTLY_VIEWED.key,
      withFirst(readList<string>(RECENTLY_VIEWED.key), listing.listingCode, RECENTLY_VIEWED.max),
    );
  }, [listing.listingCode]);

  const isSale = listing.purpose === 'sale';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const closedWord = isSale ? 'sold' : 'rented';
  const isLand = LAND_TYPES.has(listing.propertyType);
  // Land is measured by its plot; a building by its built-up area.
  const areaSqft = isLand ? listing.plotAreaSqft : listing.builtUpAreaSqft;
  const facts = listingFacts(listing);
  const rules = houseRules(listing);
  const amenities = listing.amenities ?? [];
  // The single-listing read sends every photo; fall back to the cover alone.
  const photos =
    listing.photos ?? (listing.coverImageUrl ? [{ id: 'cover', url: listing.coverImageUrl }] : []);
  const contactWord = listing.listedBy === 'agent' ? 'agent' : listing.listedBy === 'builder' ? 'builder' : 'owner';

  return (
    // Room at the foot of the page for the phone's contact bar, when there is one.
    <div
      className={`bg-surface min-h-screen lg:pb-0 ${listing.isAvailable ? 'pb-24' : ''}`}
      data-testid="property-detail-page"
    >
      <div className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <nav aria-label="Breadcrumb" className="property-breadcrumbs">
          <ol>
            <li>
              <Link to="/properties">Properties</Link>
            </li>
            <li>
              <Link to={propertyUrl(listing.city, isSale ? {} : { tab: 'rent' })}>
                {isSale ? 'For sale' : 'To rent'} in {listing.city}
              </Link>
            </li>
            <li aria-current="page">{listing.title}</li>
          </ol>
        </nav>

        {/* A listing the poster has closed keeps its page — people have shared
            this URL and search engines have indexed it — but it says plainly
            that the property is gone, and offers no contact to chase. */}
        {!listing.isAvailable && (
          <p
            role="status"
            className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-bold text-on-surface"
          >
            This property has been {closedWord}. It is no longer listed, and the owner is not
            taking enquiries.{' '}
            <Link to="/properties" className="underline">
              See what else is available
            </Link>
            .
          </p>
        )}

        <ListingGallery title={listing.title} photos={photos} />

        <div className="mt-6 lg:mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="min-w-0 space-y-8">
            <header>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-900">
                  {isSale ? 'For sale' : 'For rent'}
                </span>
                {listing.isVerified && (
                  <span
                    className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900"
                    // A badge that does not say what it checked is decoration.
                    // Our team cannot grant this without opening a document.
                    title="Our team has seen a document showing who owns this property"
                  >
                    Verified
                  </span>
                )}
                <span className="text-xs font-semibold text-on-surface-variant">{listing.listingCode}</span>
              </div>
              <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-3 text-balance">
                {listing.title}
              </h1>
              <p className="text-sm text-on-surface-variant font-semibold mt-1.5">
                <MarketplaceIcon name="pin" className="inline h-4 w-4 align-text-bottom" />{' '}
                {placeName(listing.localityPublic, listing.city)}, {listing.state}
                {listing.pincode ? ` — ${listing.pincode}` : ''}
              </p>
              {listing.isVerified && (
                <p className="text-xs font-bold text-emerald-900 mt-2">
                  Ownership checked: our team has seen a document showing who owns this property.
                </p>
              )}
              <div className="property-detail-actions">
                <CompareButton listingCode={listing.listingCode} title={listing.title} />
                {/* The locality, not the address: the exact address is never public. */}
                <a
                  className="property-compare-button"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${listing.localityPublic}, ${listing.city}, ${listing.state}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  See locality on map
                </a>
              </div>
            </header>

            {/* The four numbers a buyer compares listings on, read in one glance. */}
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-outline-variant bg-outline-variant">
              <Spec label="Type" value={humanise(listing.propertyType)} />
              <Spec label={isLand ? 'Plot area' : 'Built-up area'} value={areaSqft ? formatArea(areaSqft) : '—'} />
              {/* A plot has no rooms; two dashes would only look like missing data. */}
              {!isLand && (
                <>
                  <Spec label="Bedrooms" value={listing.bedrooms == null ? '—' : `${listing.bedrooms}`} />
                  <Spec label="Bathrooms" value={listing.bathrooms == null ? '—' : `${listing.bathrooms}`} />
                </>
              )}
            </dl>

            {listing.description && (
              <section aria-labelledby="listing-about">
                <h2 id="listing-about" className="font-heading font-black text-lg text-on-surface">
                  About this property
                </h2>
                <p className="text-sm text-on-surface-variant mt-2 leading-relaxed whitespace-pre-line text-pretty max-w-prose">
                  {listing.description}
                </p>
              </section>
            )}

            {facts.length > 0 && (
              <section aria-labelledby="listing-details">
                <h2 id="listing-details" className="font-heading font-black text-lg text-on-surface">
                  Property details
                </h2>
                <dl className="mt-3 grid sm:grid-cols-2 sm:gap-x-8">
                  {facts.map((fact) => (
                    <div
                      key={fact.label}
                      className="flex items-baseline justify-between gap-4 py-2.5 border-b border-outline-variant"
                    >
                      <dt className="text-sm text-on-surface-variant">{fact.label}</dt>
                      <dd className="text-sm font-bold text-on-surface text-right">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {rules.length > 0 && (
              <section aria-labelledby="listing-rules">
                <h2 id="listing-rules" className="font-heading font-black text-lg text-on-surface">
                  House rules
                </h2>
                <dl className="mt-3 grid sm:grid-cols-2 sm:gap-x-8">
                  {rules.map((rule) => (
                    <div
                      key={rule.label}
                      className="flex items-baseline justify-between gap-4 py-2.5 border-b border-outline-variant"
                    >
                      <dt className="text-sm text-on-surface-variant">{rule.label}</dt>
                      <dd className="text-sm font-bold text-on-surface text-right">{rule.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {amenities.length > 0 && (
              <section aria-labelledby="listing-amenities">
                <h2 id="listing-amenities" className="font-heading font-black text-lg text-on-surface">
                  Amenities
                </h2>
                <ul className="flex flex-wrap gap-2 mt-3">
                  {amenities.map((amenity) => (
                    <li
                      key={amenity}
                      className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-white px-3 py-1.5 text-sm font-semibold text-on-surface"
                    >
                      <MarketplaceIcon name="check" className="h-3.5 w-3.5 text-emerald-700" />
                      {humanise(amenity)}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <ReportListing listingCode={listing.listingCode} />
          </div>

          <aside className="lg:sticky lg:top-24">
            <ListingPriceCard listing={listing} />
          </aside>
        </div>

        {similar.length > 0 && (
          <section aria-labelledby="similar-listings" className="mt-12">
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

      {/* On a phone the price card sits below the details; this keeps the price
          and the way to contact within thumb reach the whole way down. */}
      {listing.isAvailable && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-outline-variant bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <p aria-hidden="true" className="font-heading font-black text-lg text-on-surface tabular-nums">
            {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
            {!isSale && pricePaise ? <span className="text-sm font-bold text-on-surface-variant"> /month</span> : null}
          </p>
          <a
            href="#contact"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-primary-container px-5 text-sm font-black text-on-primary-container no-underline"
          >
            Contact {contactWord}
          </a>
        </div>
      )}
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-xs font-semibold text-on-surface-variant">{label}</dt>
      <dd className="text-base font-black text-on-surface mt-0.5">{value}</dd>
    </div>
  );
}
