import { useState } from 'react';
import { Link } from 'react-router';
import { PropertyIcon } from './PropertyIcon';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import { propertyUrl } from '../property-search';

const slides: Array<{
  title: string;
  text: string;
  image: string;
  label: string;
  name: string;
  search: Record<string, string>;
}> = [
  {
    title: 'A home for your next chapter.',
    text: 'Discover apartments with room for the life you want to build.',
    image: '/prestige_high_fields.jpg',
    label: 'Explore apartments',
    name: 'Apartment living',
    search: { type: 'apartment' },
  },
  {
    title: 'More space. More possibility.',
    text: 'Find an independent home and make every corner your own.',
    image: '/hd_architectural_villa.jpg',
    label: 'Explore independent homes',
    name: 'Independent homes',
    search: { type: 'villa' },
  },
  {
    title: 'Find the space to grow.',
    text: 'Discover a new address for your business and your next big idea.',
    image: '/commercial_office_space.jpg',
    label: 'Explore commercial spaces',
    name: 'Commercial spaces',
    search: { tab: 'commercial' },
  },
];

export function PropertyHeroCarousel({ city }: { city: string }) {
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  return (
    <section
      className="property-hero"
      aria-roledescription="carousel"
      aria-label="Property discovery"
    >
      <img className="property-hero-image" src={slide.image} alt="" fetchPriority="high" />
      <div className="property-hero-shade" />
      <div className="property-container property-hero-content">
        <div className="property-hero-copy">
          <div className="property-hero-brand-row">
            <img
              className="property-hero-logo"
              src="/logo-mark.png"
              alt="Buy N Build"
              width={624}
              height={312}
            />
            <span className="property-hero-location">
              <PropertyIcon name="pin" />
              {city}
            </span>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <h1 aria-label="Properties for Buy & Rent">{slide.title}</h1>
            <p>{slide.text}</p>
            <Link className="property-hero-explore" to={propertyUrl(city, slide.search)}>
              {slide.label}
              <PropertyIcon name="arrow" />
            </Link>
          </div>
        </div>
        <div className="property-hero-scene-controls">
          <div className="property-hero-scene-label">
            <strong>{slide.name}</strong>
            <small>Illustrative image</small>
          </div>
          <div className="property-hero-arrows" role="group" aria-label="Property scene controls">
            <button
              className={`property-icon-button relative ${ICON_TIP}`}
              type="button"
              aria-label="Previous property category"
              data-tip="Previous property category"
              onClick={() => setIndex((index + slides.length - 1) % slides.length)}
            >
              <PropertyIcon name="chevron" />
            </button>
            <span aria-live="polite" aria-atomic="true">
              {index + 1} / {slides.length}
            </span>
            <button
              className={`property-icon-button relative ${ICON_TIP}`}
              type="button"
              aria-label="Next property category"
              data-tip="Next property category"
              onClick={() => setIndex((index + 1) % slides.length)}
            >
              <PropertyIcon name="chevron" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
