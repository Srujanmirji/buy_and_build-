import { useState } from 'react';
import { Link } from 'react-router';
import cityImages from '../city-images.json';
import { BUDGETS, propertyUrl } from '../property-search';
import { PROPERTY_LISTINGS } from '../fixtures';
import { PropertyIcon } from './PropertyIcon';

const localities: Record<string, string[]> = {
  Mumbai: ['Panvel', 'Thane West', 'Mira Road', 'Kharghar'],
  Hyderabad: ['Gachibowli', 'Kondapur', 'Kokapet', 'Miyapur'],
  Bengaluru: ['Whitefield', 'Sarjapur Road', 'Electronic City', 'Hebbal'],
  Pune: ['Hinjawadi', 'Wakad', 'Kharadi', 'Baner'],
  'Delhi NCR': ['Dwarka', 'Noida', 'Gurugram', 'Greater Noida'],
  Chennai: ['OMR', 'Porur', 'Velachery', 'Tambaram'],
  Kolkata: ['New Town', 'Rajarhat', 'Salt Lake', 'Joka'],
  Ahmedabad: ['Bopal', 'Gota', 'Shela', 'Satellite'],
  'Hubballi–Dharwad': ['Gokul Road', 'Vidyanagar', 'Keshwapur', 'Unkal'],
  Hubballi: ['Gokul Road', 'Vidyanagar', 'Keshwapur', 'Unkal'],
};

export function PropertyDiscovery({ city }: { city: string }) {
  const [articleTab, setArticleTab] = useState('All');
  const places = localities[city] || [
    ...new Set(PROPERTY_LISTINGS.filter((item) => item.city === city).map((item) => item.locality)),
  ];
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
              to={propertyUrl(item.name) + '#recommendations'}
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
          <p>Search, explore and keep your shortlist close on our mobile-friendly website.</p>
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
            <PropertyIcon name="heart" />
            Save a shortlist on this device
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
          {places.length ? (
            <div className="property-locality-grid">
              {places.map((place, index) => (
                <Link
                  className="property-locality-card"
                  key={place}
                  to={propertyUrl(city, { q: place }) + '#recommendations'}
                >
                  <img
                    src={
                      [
                        '/prestige_high_fields.jpg',
                        '/hd_architectural_villa.jpg',
                        '/commercial_office_space.jpg',
                        '/hero_house_bg.jpg',
                      ][index % 4]
                    }
                    alt=""
                    loading="lazy"
                  />
                  <strong>{place}</strong>
                  <small>
                    Search this locality
                    <PropertyIcon name="arrow" />
                  </small>
                </Link>
              ))}
            </div>
          ) : (
            <p className="property-empty">
              Locality information is not available for this city yet.
            </p>
          )}
          <p className="property-caption">
            Illustrative locality images. Growth and price data are not available.
          </p>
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
              { icon: 'heart', title: 'Keep a shortlist', text: 'Save properties on this device.' },
            ].map((item) => (
              <div key={item.title}>
                <PropertyIcon name={item.icon as 'search' | 'shield' | 'user' | 'heart'} />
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
                key: 'construction',
                text: 'Ongoing projects',
                icon: 'building',
              },
              {
                name: 'New Launch',
                key: 'new-launch',
                text: 'Recently launched projects',
                icon: 'home',
              },
            ].map((item) => (
              <Link
                key={item.key}
                to={propertyUrl(city, { possession: item.key }) + '#recommendations'}
              >
                <span className="property-round-icon">
                  <PropertyIcon name={item.icon as 'key' | 'building' | 'home'} />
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
            {BUDGETS.map((budget) => (
              <Link
                key={budget.id}
                to={propertyUrl(city, { budget: budget.id }) + '#recommendations'}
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
            <Link className="property-primary-button" to="/seller">
              Post Property
              <PropertyIcon name="arrow" />
            </Link>
            <Link className="property-light-button" to="/seller">
              Seller Dashboard
            </Link>
          </div>
          <small>Identity verification and listing approval apply.</small>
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
          {[
            {
              title: 'Buying Residential Property',
              text: 'Apartments and independent homes',
              image: '/hd_architectural_villa.jpg',
              values: { intent: 'buy' },
            },
            {
              title: 'Renting a Home',
              text: 'Find a place to settle in',
              image: '/hero_house_bg.jpg',
              values: { intent: 'rent' },
            },
            {
              title: 'Commercial Property',
              text: 'A space for your business',
              image: '/commercial_office_space.jpg',
              values: { intent: 'commercial' },
            },
            {
              title: 'Plots and Land',
              text: 'Room for your own plans',
              image: '/hero_house_bg.jpg',
              values: { intent: 'plots' },
            },
            {
              title: 'New Launch Projects',
              text: 'Explore project availability',
              image: '/prestige_high_fields.jpg',
              values: { intent: 'new-launch' },
            },
          ].map((item) => (
            <Link key={item.title} to={propertyUrl(city, item.values) + '#recommendations'}>
              <img src={item.image} alt="" loading="lazy" />
              <span>
                <strong>{item.title}</strong>
                <small>{item.text}</small>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
