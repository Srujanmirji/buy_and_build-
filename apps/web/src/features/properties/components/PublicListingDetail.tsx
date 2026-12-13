import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { ReportListing } from './ReportListing';
import { ListingMedia } from './ListingGallery';
import { CompareButton } from './CompareButton';
import { RECENTLY_VIEWED, readList, withFirst, writeList } from '../../../shared/lib/browser-lists';
import { propertyUrl } from '../property-search';
import { AdSlot } from './AdSlot';
import { ListingPriceCard, ListingQuickActions, ListingSellerCard, memberSince, postedOn } from './ListingPriceCard';
import { PropertyCard } from './PropertyCard';
import { ListingAreaMap } from './ListingAreaMap';
import { NearbyPlaces } from './NearbyPlaces';
import { isMapPickerAvailable } from '../../../shared/api/google-maps.api';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import {
  furnishingLabel,
  houseRuleBadges,
  houseRules,
  humanise,
  listingFacts,
  propertyTypeLabel,
  ratePerSqft,
  versusMedian,
  rentUnit,
} from '../listing-facts';
import { PgRoomsTable } from './PgRoomsTable';
import { AMENITIES } from '@buybuild/utils/listing-form/amenities';
import { placeName } from '../../../shared/lib/place-name';
import { FURNISHING_ITEMS } from '@buybuild/utils/listing-form/furnishing-items';
import { useIsOwnListing } from '../use-is-own-listing';

/**
 * The detail page for a listing that came from the database.
 *
 * It renders what the public API returns, which is deliberately less than a
 * listing holds: no seller name, no phone, no exact address, no map point.
 * Contact goes through the reveal flow rather than being printed here.
 *
 * Photos and the overview sit side by side on a wide screen. Below them the
 * sections run in one column, with the contact card kept in view beside
 * them; once the top has scrolled away, a slim bar keeps the title, price
 * and contact above the section tabs. A tab and its section appear only
 * when the listing has something to put there: there is no travel-time or
 * locality-statistics data, so those sections are left out, not invented.
 */
interface PublicListingDetailProps {
  listing: PublicListing;
  /** Live listings like this one; none means the section is left out. */
  similar?: PublicListing[];
  /** Live figures for the listing's locality; none means the section is left out. */
  locality?: PlaceSummary | null;
}

const FURNISHING_ICON: Record<string, MarketplaceIconName> = {
  light: 'bulb',
  ac: 'sun',
  tv: 'monitor',
  geyser: 'droplet',
  water_purifier: 'droplet',
  washing_machine: 'refresh',
  exhaust_fan: 'refresh',
  fan: 'refresh',
  bed: 'home',
  modular_kitchen: 'grid',
  gas_stove: 'zap',
  microwave: 'zap',
};

// The yes-or-no rules are badges; these three are terms, listed beside them.
const BADGE_RULES = new Set(['Who can rent', 'Non-veg cooking', 'Pets']);

export function PublicListingDetail({ listing, similar = [], locality = null }: PublicListingDetailProps) {
  // Remembered in this browser for the landing page's "Recently viewed".
  useEffect(() => {
    writeList(
      RECENTLY_VIEWED.key,
      withFirst(readList<string>(RECENTLY_VIEWED.key), listing.listingCode, RECENTLY_VIEWED.max),
    );
  }, [listing.listingCode]);

  const top = useRef<HTMLDivElement>(null);
  const isMine = useIsOwnListing(listing.listingCode);
  const isPastTop = useIsScrolledPast(top);

  const isSale = listing.purpose === 'sale';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const price = pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request';
  const closedWord = isSale ? 'sold' : 'rented';
  const facts = listingFacts(listing);
  const badges = houseRuleBadges(listing);
  const terms = houseRules(listing).filter((rule) => !BADGE_RULES.has(rule.label));
  const amenities = listing.amenities ?? [];
  const furnishing = furnishingLabel(listing.furnishing);
  // In the post form's order; only items the poster said come with it.
  const furnishingItems = FURNISHING_ITEMS.filter((item) => (listing.furnishingItems?.[item.value] ?? 0) > 0).map(
    (item) => ({ ...item, count: listing.furnishingItems?.[item.value] ?? 0 }),
  );
  const role = listing.listedBy ?? 'owner';
  const place = placeName(listing.localityPublic, listing.city);
  const posted = postedOn(listing.publishedAt);
  // No Maps key, no map: the link below still opens the area in Google Maps.
  const hasAreaPoint = listing.latitude != null && listing.longitude != null;
  const showsMap = hasAreaPoint && isMapPickerAvailable();
  // The single-listing read sends every photo; fall back to the cover alone.
  const photos =
    listing.photos ?? (listing.coverImageUrl ? [{ id: 'cover', url: listing.coverImageUrl }] : []);

  const sections: Array<{ id: string; label: string; isShown: boolean }> = [
    { id: 'details', label: 'Overview', isShown: true },
    { id: 'floor-plans', label: 'Floor plans', isShown: Boolean(listing.floorPlans?.length) },
    { id: 'furnishing', label: 'Furnishing', isShown: furnishing !== null },
    { id: 'amenities', label: 'Amenities', isShown: amenities.length > 0 },
    { id: 'rules', label: 'House rules', isShown: badges.length + terms.length > 0 },
    { id: 'locality', label: 'Locality', isShown: true },
    { id: 'insights', label: 'Locality insights', isShown: locality !== null },
    { id: 'owner', label: `${humanise(role)} overview`, isShown: true },
    { id: 'similar', label: 'Similar listings', isShown: similar.length > 0 },
  ];
  const shown = sections.filter((section) => section.isShown);

  return (
    // Room at the foot of the page for the phone's contact bar, when there is one.
    <div className={`property-detail-page ${listing.isAvailable ? 'has-contact-bar' : ''}`} data-testid="property-detail-page">
      <div className="property-detail-shell">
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
          <p role="status" className="property-detail-closed">
            This property has been {closedWord}. It is no longer listed, and the {role} is not taking
            enquiries. <Link to="/properties">See what else is available</Link>.
          </p>
        )}

        <div ref={top} className="property-detail-top">
          <ListingMedia title={listing.title} photos={photos} video={listing.video} />
          <div className="property-detail-side">
            <ListingPriceCard listing={listing} />
            <ListingQuickActions listing={listing} isMine={isMine} />
          </div>
        </div>
      </div>

      <div className="property-sticky-nav">
        {/* Shown on a wide screen once the overview has scrolled away; the
            phone has its own bar at the bottom instead. */}
        <div className="property-compact-bar" data-shown={isPastTop} aria-hidden={!isPastTop}>
          <div>
            <p className="property-compact-title">{listing.title}</p>
            <p className="property-compact-price">
              <strong>{price}</strong>
              {!isSale && pricePaise ? rentUnit(listing) : ''}
              {!isSale && listing.securityDepositPaise ? (
                <span> · Deposit {formatPropertyPrice(listing.securityDepositPaise)}</span>
              ) : null}
            </p>
          </div>
          {listing.isAvailable && !isMine && (
            <a href="#contact" className="property-cta" tabIndex={isPastTop ? undefined : -1}>
              <MarketplaceIcon name="phone" className="h-4 w-4" />
              Contact {humanise(role)}
            </a>
          )}
        </div>
        <SectionTabs sections={shown} />
      </div>

      <div className="property-detail-shell property-detail-sections">
        <div className="property-detail-column">
          <DetailSection id="details" icon="file" title="Property information">
            {listing.description && <p className="property-detail-prose">{listing.description}</p>}
            {listing.pgRoomOptions?.length ? <PgRoomsTable rooms={listing.pgRoomOptions} /> : null}
            <dl className="property-facts">
              <Fact label="Listing type" value={isSale ? 'Sale' : 'Rent'} />
              <Fact label="Property type" value={propertyTypeLabel(listing.propertyType)} />
              <Fact label="City" value={listing.city} />
              <Fact label="Locality" value={place} />
              {listing.bedrooms != null && <Fact label="Bedrooms" value={`${listing.bedrooms}`} />}
              {listing.bathrooms != null && <Fact label="Bathrooms" value={`${listing.bathrooms}`} />}
              {facts.map((fact) => (
                <Fact key={fact.label} label={fact.label} value={fact.value} />
              ))}
              {posted && <Fact label="Posted on" value={posted} />}
              <Fact label="Listing code" value={listing.listingCode} />
            </dl>
            <div className="property-detail-actions">
              <CompareButton listingCode={listing.listingCode} title={listing.title} />
              {/* A link, not an embed: YouTube stays out of the page's CSP. */}
              {listing.videoUrl && (
                <a className="property-outline-button" href={listing.videoUrl} target="_blank" rel="noopener noreferrer">
                  Video walkthrough
                  <span className="sr-only"> (opens YouTube in a new tab)</span>
                </a>
              )}
            </div>
          </DetailSection>

          {listing.floorPlans?.length ? (
            <DetailSection id="floor-plans" icon="grid" title="Floor plans">
              <ul className="project-plans">
                {listing.floorPlans.map((plan, index) => (
                  <li key={plan.id}>
                    <a href={plan.url} target="_blank" rel="noopener noreferrer">
                      <img src={plan.url} alt={`${listing.title}, floor plan ${index + 1}`} loading="lazy" />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </DetailSection>
          ) : null}

          {furnishing && (
            <DetailSection id="furnishing" icon="box" title="Furnishing details">
              <ul className="property-icon-tiles">
                <li>
                  <MarketplaceIcon name="box" className="h-5 w-5" />
                  {furnishing}
                </li>
                {furnishingItems.map((item) => (
                  <li key={item.value}>
                    <MarketplaceIcon name={FURNISHING_ICON[item.value] ?? 'check'} className="h-5 w-5" />
                    {item.count > 1 ? `${item.label} × ${item.count}` : item.label}
                  </li>
                ))}
              </ul>
              {listing.furnishing !== 'unfurnished' && furnishingItems.length === 0 && (
                <p className="property-detail-muted">
                  The {role} has not listed the items included. Ask when you get in touch.
                </p>
              )}
            </DetailSection>
          )}

          {amenities.length > 0 && (
            <DetailSection id="amenities" icon="star" title="Amenities">
              <ul className="property-icon-tiles">
                {amenities.map((amenity) => (
                  <li key={amenity}>
                    <MarketplaceIcon name={AMENITIES[amenity]?.icon ?? 'check'} className="h-5 w-5" />
                    {AMENITIES[amenity]?.label ?? humanise(amenity)}
                  </li>
                ))}
              </ul>
            </DetailSection>
          )}

          {badges.length + terms.length > 0 && (
            <DetailSection id="rules" icon="key" title="House rules">
              {badges.length > 0 && (
                <ul className="property-rule-badges">
                  {badges.map((badge) => (
                    <li key={badge.label} data-allowed={badge.isAllowed}>
                      <MarketplaceIcon name={badge.isAllowed ? 'check' : 'ban'} className="h-4 w-4" />
                      {badge.label}
                    </li>
                  ))}
                </ul>
              )}
              {terms.length > 0 && (
                <dl className="property-facts property-facts-terms">
                  {terms.map((term) => (
                    <Fact key={term.label} label={term.label} value={term.value} />
                  ))}
                </dl>
              )}
            </DetailSection>
          )}

          <DetailSection id="locality" icon="pin" title={showsMap ? 'Locality & nearby places' : 'Locality'}>
            <p className="property-locality-name">
              {place}, {listing.city}
              {listing.pincode ? ` – ${listing.pincode}` : ''}
            </p>
            {showsMap && listing.latitude != null && listing.longitude != null && (
              <ListingAreaMap latitude={listing.latitude} longitude={listing.longitude} place={place} />
            )}
            <p className="property-detail-muted">
              {hasAreaPoint ? 'The pin shows where the property is. ' : ''}
              The full address is shared by the {role} once you are in touch.
              {showsMap ? '' : ' Nearby places are not available for this listing yet.'}
            </p>
            {/* The pinned point, or the locality by name when there is no pin. */}
            <a
              className="property-compare-button"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                hasAreaPoint
                  ? `${listing.latitude},${listing.longitude}`
                  : `${listing.localityPublic}, ${listing.city}, ${listing.state}`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MarketplaceIcon name="locate" className="h-4 w-4" />
              {hasAreaPoint ? 'Open in Google Maps' : `See ${place} on Google Maps`}
            </a>
            {showsMap && listing.latitude != null && listing.longitude != null && (
              <NearbyPlaces latitude={listing.latitude} longitude={listing.longitude} />
            )}
          </DetailSection>

          {locality && <LocalityInsights listing={listing} place={locality} />}

          <DetailSection id="owner" icon="user" title={`${humanise(role)} overview`}>
            <ul className="property-owner-facts">
              <li>
                <MarketplaceIcon name="user" className="h-4 w-4" />
                {listing.sellerName
                  ? `${listing.sellerName}, ${role === 'owner' ? 'the owner, listing without a broker' : `the ${role}`}`
                  : role === 'owner'
                    ? 'Individual owner, listing without a broker'
                    : `Listed by the ${role}`}
              </li>
              {listing.sellerSince && (
                <li>
                  <MarketplaceIcon name="clock" className="h-4 w-4" />
                  {memberSince(listing.sellerSince)}
                </li>
              )}
              {posted && (
                <li>
                  <MarketplaceIcon name="calendar" className="h-4 w-4" />
                  Posted on {posted}
                </li>
              )}
              <li>
                <MarketplaceIcon name={listing.isVerified ? 'check' : 'file'} className="h-4 w-4" />
                {listing.isVerified ? 'Ownership document checked by our team' : 'Ownership not yet verified'}
              </li>
              <li>
                <MarketplaceIcon name="lock" className="h-4 w-4" />
                Phone number shared only after you reveal contact
              </li>
            </ul>
            <ReportListing listingCode={listing.listingCode} />
          </DetailSection>

          {similar.length > 0 && (
            <SimilarListings
              title={listing.isAvailable ? `Similar listings in ${listing.city}` : 'Still available nearby'}
              listings={similar}
            />
          )}
        </div>

        <aside className="property-detail-aside" aria-label="Contact">
          <ListingSellerCard listing={listing} isMine={isMine} />
          <AdSlot placement="property_detail_sidebar" city={listing.city} variant="card" />
        </aside>

        <aside className="property-post-band" aria-label="List your property">
          <div>
            <h2>Have a property to rent or sell?</h2>
            <p>List it on Buy N Build and hear from tenants and buyers directly.</p>
          </div>
          <Link to="/properties/post" className="property-cta">
            Post your property
          </Link>
        </aside>
      </div>

      {/* On a phone the contact card is far down the page; this keeps the
          price and the way to contact within thumb reach. */}
      {listing.isAvailable && (
        <div className="property-contact-bar">
          <p aria-hidden="true">
            {price}
            {!isSale && pricePaise ? <span>{rentUnit(listing)}</span> : null}
          </p>
          {isMine ? (
            <Link to="/account/listings" className="property-cta">
              Manage listing
            </Link>
          ) : (
            <a href="#contact" className="property-cta">
              Contact {humanise(role)}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/** True once the element has scrolled up under the site header. */
function useIsScrolledPast(element: RefObject<HTMLElement | null>): boolean {
  const [isPast, setIsPast] = useState(false);

  useEffect(() => {
    const target = element.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsPast(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      // The site header covers the top 72px.
      { rootMargin: '-72px 0px 0px 0px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [element]);

  return isPast;
}

/** Jump links to each section, marking the one being read. */
function SectionTabs({ sections }: { sections: Array<{ id: string; label: string }> }) {
  const [active, setActive] = useState(sections[0]?.id ?? '');
  const ids = sections.map((section) => section.id).join(' ');

  useEffect(() => {
    // Without it the tabs still jump; they just do not follow the scroll.
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActive(visible.target.id);
      },
      // The band just under the sticky header, bar and tabs.
      { rootMargin: '-200px 0px -55% 0px' },
    );
    ids.split(' ').forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [ids]);

  return (
    <nav aria-label="Sections" className="property-section-tabs">
      <ul>
        {sections.map((section) => (
          <li key={section.id}>
            <a href={`#${section.id}`} aria-current={active === section.id ? 'location' : undefined}>
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function DetailSection({
  id,
  icon,
  title,
  children,
}: {
  id: string;
  icon: MarketplaceIconName;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="property-detail-card property-detail-section">
      <h2 id={`${id}-title`}>
        <span aria-hidden="true">
          <MarketplaceIcon name={icon} className="h-4 w-4" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * What a home here usually costs, from the listings live in the same
 * locality right now. The API sends a median only once enough listings back
 * it, and the page says plainly where the figures come from.
 */
function LocalityInsights({ listing, place }: { listing: PublicListing; place: PlaceSummary }) {
  const isSale = listing.purpose === 'sale';
  const locality = place.locality ?? listing.localityPublic;
  const median = isSale ? place.medianPricePerSqftPaise : place.medianMonthlyRentPaise;
  const own = isSale ? ratePerSqft(listing) : listing.monthlyRentPaise;
  // ratePerSqft is in rupees; the median is in paise.
  const comparison = versusMedian(own, median === null ? null : isSale ? median / 100 : median);

  return (
    <DetailSection id="insights" icon="chart" title={`Locality insights: ${locality}`}>
      <div className="property-insights">
        {median !== null && (
          <div>
            <p className="property-insight-label">{isSale ? 'Median price per sq ft' : 'Median rent'}</p>
            <p className="property-insight-value">
              {isSale ? `₹${Math.round(median / 100).toLocaleString('en-IN')}` : formatPropertyPrice(median)}
              {isSale ? '' : <span> / month</span>}
            </p>
            <p className="property-insight-note">
              Across the {isSale ? 'sales' : `${place.rentCount} rentals`} listed in {locality} now.
              {comparison && (
                <>
                  {' '}
                  This one is <strong>{comparison}</strong>.
                </>
              )}
            </p>
          </div>
        )}
        <div>
          <p className="property-insight-label">Listed in {locality}</p>
          <p className="property-insight-value">{place.total}</p>
          <p className="property-insight-note">
            {place.rentCount} for rent · {place.saleCount} for sale
          </p>
        </div>
      </div>
      <p className="property-detail-muted">
        From live listings on Buy N Build, not market data. Homes of every size and type are counted
        together.
      </p>
      {place.localitySlug && (
        <Link className="property-compare-button" to={`/properties/in/${place.citySlug}/${place.localitySlug}`}>
          See all properties in {locality}
        </Link>
      )}
    </DetailSection>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function SimilarListings({ title, listings }: { title: string; listings: PublicListing[] }) {
  const track = useRef<HTMLUListElement>(null);
  const scroll = (direction: 1 | -1) =>
    track.current?.scrollBy({
      left: direction * track.current.clientWidth * 0.9,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });

  return (
    <section id="similar" aria-labelledby="similar-title" className="property-detail-card property-similar">
      <div className="property-similar-head">
        <h2 id="similar-title">{title}</h2>
        {listings.length > 1 && (
          <div>
            <button type="button" onClick={() => scroll(-1)} aria-label="Previous listings">
              <MarketplaceIcon name="chevron" className="h-5 w-5 rotate-90" />
            </button>
            <button type="button" onClick={() => scroll(1)} aria-label="More listings">
              <MarketplaceIcon name="chevron" className="h-5 w-5 -rotate-90" />
            </button>
          </div>
        )}
      </div>
      <ul ref={track} className="property-similar-track">
        {listings.map((item) => (
          <li key={item.listingCode}>
            <PropertyCard listing={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
