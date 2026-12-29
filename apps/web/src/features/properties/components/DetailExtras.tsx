import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import { ratePerSqft, versusMedian } from '../listing-facts';
import { DetailSection } from './DetailSection';
import { PropertyCard } from './PropertyCard';

export const GROUP_ICON: Record<string, MarketplaceIconName> = {
  'price-details': 'key',
  commercial: 'building',
  plot: 'grid',
  pg: 'home',
  flatmate: 'user',
};

export const FURNISHING_ICON: Record<string, MarketplaceIconName> = {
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

/** True once the element has scrolled up under the site header. */
export function useIsScrolledPast(element: RefObject<HTMLElement | null>): boolean {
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
export function SectionTabs({ sections }: { sections: Array<{ id: string; label: string }> }) {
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

/**
 * What a home here usually costs, from the listings live in the same
 * locality right now. The API sends a median only once enough listings back
 * it, and the page says plainly where the figures come from.
 */
export function LocalityInsights({ listing, place }: { listing: PublicListing; place: PlaceSummary }) {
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

export function SimilarListings({ title, listings }: { title: string; listings: PublicListing[] }) {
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
            <button type="button" onClick={() => scroll(-1)} aria-label="Previous listings" data-tip="Previous listings" className={`relative ${ICON_TIP}`}>
              <MarketplaceIcon name="chevron" className="h-5 w-5 rotate-90" />
            </button>
            <button type="button" onClick={() => scroll(1)} aria-label="More listings" data-tip="More listings" className={`relative ${ICON_TIP}`}>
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
