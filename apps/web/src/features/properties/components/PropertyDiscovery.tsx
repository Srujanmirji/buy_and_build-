import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { PlaceSummaryLink } from '@buybuild/contracts/types';
import cityImages from '../city-images.json';
import { SALE_BUDGETS } from '../../../shared/lib/budget-bands';
import { fetchPlace, placeSlug } from '../places.api';
import { propertyUrl } from '../property-search';
import { AdSlot } from './AdSlot';
import { PropertyIcon } from './PropertyIcon';

const LOCALITY_IMAGES = [
  '/prestige_high_fields.jpg',
  '/hd_architectural_villa.jpg',
  '/commercial_office_space.jpg',
  '/hero_house_bg.jpg',
];

/** Shortcuts shown; the city page lists every locality. */
const MAX_LOCALITIES = 8;

type Localities =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; citySlug: string; places: PlaceSummaryLink[] };

/**
 * The localities that have their own page — real listings, enough of them.
 *
 * This used to be a hand-typed list per city, which pointed at places we had
 * nothing in and missed the ones we did.
 */
function useLocalities(city: string): Localities {
  const [result, setResult] = useState<Localities & { city?: string }>({ state: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    fetchPlace(placeSlug(city))
      .then((place) => {
        if (isCurrent) setResult({ city, state: 'ready', citySlug: place?.citySlug ?? '', places: place?.localities ?? [] });
      })
      .catch(() => {
        if (isCurrent) setResult({ city, state: 'error' });
      });
    return () => {
      isCurrent = false;
    };
  }, [city]);

  // A result for the previous city is not an answer about this one.
  return result.city === city ? result : { state: 'loading' };
}

const SERVICE_LINKS: Array<{
  title: string;
  text: string;
  image: string;
  values: Record<string, string>;
}> = [
  {
    title: 'Buying Residential Property',
    text: 'Apartments and independent homes',
    image: '/hd_architectural_villa.jpg',
    values: {},
  },
  {
    title: 'Renting a Home',
    text: 'Find a place to settle in',
    image: '/hero_house_bg.jpg',
    values: { tab: 'rent' },
  },
  {
    title: 'Commercial Property',
    text: 'A space for your business',
    image: '/commercial_office_space.jpg',
    values: { tab: 'commercial' },
  },
  {
    title: 'Plots and Land',
    text: 'Room for your own plans',
    image: '/hero_house_bg.jpg',
    values: { tab: 'plots' },
  },
];

const BUDGET_LINKS = SALE_BUDGETS.filter((band) => band.id !== 'all');

export function PropertyDiscovery({ city }: { city: string }) {
  const [articleTab, setArticleTab] = useState('All');
  const localities = useLocalities(city);
  return (
    <>
      <section className="property-section" id="cities">
        <div className="property-section-heading">
          <div>
            <h2>Explore real estate in popular Indian cities</h2>
            <p>Find a place in a city you love.</p>
          </div>
        </div>
        <div className="property-city-grid">
          {cityImages.map((item) => (
            <Link
              className="property-city-card"
              key={item.name}
              to={propertyUrl(item.name)}
            >
              <img
                src={item.image}
                alt={
                  item.name === 'Delhi NCR'
                    ? 'Rashtrapati Bhavan in New Delhi'
                    : `${item.name} city view`
                }
                loading="lazy"
                width="330"
                height="220"
              />
              <span>
                <strong>{item.name}</strong>
                <small>
                  Explore properties
                  <PropertyIcon name="arrow" />
                </small>
              </span>
            </Link>
          ))}
        </div>
        <details className="property-photo-credits">
          <summary>City photo credits</summary>
          {cityImages.map((item) => (
            <p key={item.name}>
              <a href={item.source} target="_blank" rel="noreferrer">
                {item.name}: {item.author}
              </a>{' '}
              ·{' '}
              <a href={item.licenseUrl} target="_blank" rel="noreferrer">
                {item.license}
              </a>{' '}
              · Cropped to fit.
            </p>
          ))}
        </details>
      </section>
      <section className="property-app-banner" aria-label="Search on mobile">
        <div className="property-phone-preview" aria-hidden="true">
          <span>Buy N Build</span>
          <img src="/prestige_high_fields.jpg" alt="" loading="lazy" />
          <strong>Your next home.</strong>
          <div />
          <div />
        </div>
        <div>
          <h2>Find your next home, wherever you are.</h2>
          <p>Search and explore properties on our mobile-friendly website.</p>
          <a className="property-outline-button" href="#property-search">
            Start exploring
            <PropertyIcon name="arrow" />
          </a>
          <small>Native app downloads are not available yet.</small>
        </div>
        <ul>
          <li>
            <PropertyIcon name="search" />
            Search by city and locality
          </li>
          <li>
            <PropertyIcon name="filter" />
            Filter by BHK, budget and furnishing
          </li>
          <li>
            <PropertyIcon name="home" />
            Explore homes at your pace
          </li>
        </ul>
      </section>
      <div className="property-split-section">
        <section className="property-section" id="localities">
          <div className="property-section-heading">
            <div>
              <h2>Explore localities in {city}</h2>
              <p>A closer look at your next neighbourhood.</p>
            </div>
          </div>
          {localities.state === 'loading' && (
            <p className="property-empty" role="status">
              Finding localities in {city}…
            </p>
          )}
          {localities.state === 'error' && (
            <p className="property-empty" role="alert">
              Could not load localities right now.{' '}
              <Link to="/properties/in">Browse by city and locality</Link>
            </p>
          )}
          {localities.state === 'ready' && !localities.places.length && (
            <p className="property-empty">
              No locality in {city} has enough listings for its own page yet.{' '}
              <Link to="/properties/in">Browse by city and locality</Link>
            </p>
          )}
          {localities.state === 'ready' && localities.places.length > 0 && (
            <div className="property-locality-grid">
              {localities.places.slice(0, MAX_LOCALITIES).map((place, index) => (
                <Link
                  className="property-locality-card"
                  key={place.slug}
                  to={`/properties/in/${localities.citySlug}/${place.slug}`}
                >
                  <img
                    src={LOCALITY_IMAGES[index % LOCALITY_IMAGES.length]}
                    alt=""
                    loading="lazy"
                  />
                  <strong>{place.name}</strong>
                  <small>
                    {place.total} {place.total === 1 ? 'listing' : 'listings'}
                    <PropertyIcon name="arrow" />
                  </small>
                </Link>
              ))}
            </div>
          )}
          {localities.state === 'ready' && localities.places.length > 0 && (
            <p className="property-caption">
              Illustrative images. Each locality page has its own prices and listings.
            </p>
          )}
        </section>
        <section className="property-section">
          <div className="property-section-heading">
            <div>
              <h2>Make your next move with Buy N Build</h2>
              <p>A clearer way to explore property.</p>
            </div>
          </div>
          <div className="property-trust-list">
            {[
              {
                icon: 'search',
                title: 'Search your way',
                text: 'City, locality, type and budget.',
              },
              { icon: 'shield', title: 'Contact privacy', text: 'Locked contacts stay private.' },
              { icon: 'user', title: 'Owners & agents', text: 'See who listed the property.' },
              {
                icon: 'key',
                title: 'Owner listings',
                text: 'Filter to homes posted by the owner.',
              },
            ].map((item) => (
              <div key={item.title}>
                <PropertyIcon name={item.icon as 'search' | 'shield' | 'user' | 'key'} />
                <strong>{item.title}</strong>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="property-split-section property-budget-row">
        <section className="property-section">
          <div className="property-section-heading">
            <div>
              <h2>Properties by possession timeline</h2>
              <p>Find a home to suit your plans.</p>
            </div>
          </div>
          <div className="property-possession-grid">
            {[
              { name: 'Ready to Move', key: 'ready', text: 'Completed properties', icon: 'key' },
              {
                name: 'Under Construction',
                key: 'under_construction',
                text: 'Ongoing projects',
                icon: 'building',
              },
            ].map((item) => (
              <Link
                key={item.key}
                to={propertyUrl(city, { possession: item.key })}
              >
                <span className="property-round-icon">
                  <PropertyIcon name={item.icon as 'key' | 'building'} />
                </span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.text}</small>
                </span>
                <PropertyIcon name="arrow" />
              </Link>
            ))}
          </div>
        </section>
        <section className="property-section" id="budget">
          <div className="property-section-heading">
            <div>
              <h2>Browse properties by budget</h2>
              <p>A space that fits your budget.</p>
            </div>
          </div>
          <div className="property-budget-grid">
            {BUDGET_LINKS.map((budget) => (
              <Link
                key={budget.id}
                to={propertyUrl(city, { budget: budget.id })}
              >
                <strong>{budget.label}</strong>
                <span>
                  Explore
                  <PropertyIcon name="arrow" />
                </span>
              </Link>
            ))}
          </div>
        </section>
        <AdSlot placement="properties_landing" city={city} variant="banner" className="property-section" />
      </div>
      <section className="property-section" id="insights">
        <div className="property-section-heading">
          <div>
            <h2>Property insights & articles</h2>
            <p>Space for useful reads before your next move.</p>
          </div>
          <Link className="property-text-link" to="/support">
            Visit help centre
            <PropertyIcon name="arrow" />
          </Link>
        </div>
        <div className="property-article-tabs" role="group" aria-label="Article category">
          {['All', 'News', 'Tax & Legal', 'Investment', 'Home Buying Guides'].map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={tab === articleTab}
              onClick={() => setArticleTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="property-article-empty" role="status">
          <PropertyIcon name="book" />
          <div>
            <h3>
              {articleTab === 'All'
                ? 'Our property reading room is on its way.'
                : `No ${articleTab.toLowerCase()} articles published yet.`}
            </h3>
            <p>We’ll show dated articles here once a verified content source is connected.</p>
          </div>
          <Link className="property-outline-button" to="/support">
            Property listing help
            <PropertyIcon name="arrow" />
          </Link>
        </div>
      </section>
      <section className="property-seller-banner">
        <div>
          <h2>Sell or rent your property with Buy N Build</h2>
          <p>Reach buyers and tenants looking for properties like yours.</p>
          <div>
            <Link className="property-primary-button" to="/properties/post">
              Post Property
              <PropertyIcon name="arrow" />
            </Link>
            <Link className="property-light-button" to="/account/listings">
              Your listings
            </Link>
          </div>
          <small>Free. Live as soon as you post; our team checks every listing.</small>
        </div>
        <div className="property-seller-illustration" aria-hidden="true">
          <PropertyIcon name="home" />
          <PropertyIcon name="key" />
        </div>
      </section>
      <section className="property-section">
        <div className="property-section-heading">
          <div>
            <h2>Explore real estate services</h2>
            <p>More ways to find your next space.</p>
          </div>
        </div>
        <div className="property-service-grid">
          {SERVICE_LINKS.map(
            (item: {
              title: string;
              text: string;
              image: string;
              values: Record<string, string>;
            }) => (
              <Link key={item.title} to={propertyUrl(city, item.values)}>
                <img src={item.image} alt="" loading="lazy" />
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.text}</small>
                </span>
              </Link>
            ),
          )}
        </div>
      </section>
    </>
  );
}
