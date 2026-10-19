import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CITIES_LIST, getStoredCity, setStoredCity } from '../../../lib/locationStore';
import { PropertyIcon } from '../../properties/components/PropertyIcon';
import { propertyUrl } from '../../properties/property-search';

const marketplaces = [
  { id: 'properties', label: 'Properties', icon: 'home' },
  { id: 'materials', label: 'Materials', icon: 'building' },
  { id: 'services', label: 'Services', icon: 'key' },
] as const;

export function HeroSection() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<(typeof marketplaces)[number]['id']>('properties');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState(getStoredCity);

  useEffect(() => {
    const syncCity = () => setCity(getStoredCity());
    window.addEventListener('buybuild:location-changed', syncCity);
    return () => window.removeEventListener('buybuild:location-changed', syncCity);
  }, []);

  return (
    <section className="home-hero" aria-labelledby="home-headline">
      <div className="home-hero-scene">
        <img src="/hero-architecture.png" alt="" fetchPriority="high" width={1536} height={1024} />
        <div className="home-hero-fade" />
        <div className="home-container home-hero-copy">
          <p className="home-eyebrow">India&apos;s 3-in-1 construction marketplace</p>
          <h1 id="home-headline">
            Build better.
            <br />
            Find faster.
            <br />
            <span>Live smarter.</span>
          </h1>
          <p className="home-hero-description">
            Properties, construction materials and trusted local services — everything you need to
            build a better, faster and smarter future.
          </p>
        </div>
      </div>
      <div className="home-container home-search-wrap">
        <div className="home-search-tabs" role="group" aria-label="Search marketplace">
          {marketplaces.map((marketplace) => (
            <button
              key={marketplace.id}
              type="button"
              aria-pressed={activeTab === marketplace.id}
              onClick={() => setActiveTab(marketplace.id)}
            >
              <PropertyIcon name={marketplace.icon} />
              <span>{marketplace.label}</span>
            </button>
          ))}
        </div>
        <form
          className="home-search-panel"
          role="search"
          aria-label="Marketplace search"
          onSubmit={(event) => {
            event.preventDefault();
            const params = new URLSearchParams({ search: query.trim() });
            if (activeTab !== 'materials') params.set('city', city);
            navigate(`/${activeTab}?${params}`);
          }}
        >
          <div className="home-search-row">
            <div className="home-search-field">
              <PropertyIcon name="search" />
              <label className="sr-only" htmlFor="home-search-query">
                Search {activeTab}
              </label>
              <input
                id="home-search-query"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search ${activeTab === 'properties' ? 'locality, property or project' : activeTab === 'materials' ? 'cement, steel or building materials' : 'architects, plumbers or electricians'}...`}
              />
            </div>
            <div className="home-search-field home-city-field">
              <PropertyIcon name="pin" />
              <label className="sr-only" htmlFor="home-search-city">
                City
              </label>
              <select
                id="home-search-city"
                value={city}
                onChange={(event) => {
                  setCity(event.target.value);
                  setStoredCity(event.target.value);
                }}
              >
                {CITIES_LIST.map((option) => (
                  <option key={option.name} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>
            </div>
            <button className="home-button" type="submit">
              Search <PropertyIcon name="arrow" />
            </button>
          </div>
          <div className="home-popular-links">
            <strong>Popular:</strong>
            {activeTab === 'properties' && (
              <>
                <Link to={propertyUrl(city, { bhk: '2' })}>2 BHK Flats</Link>
                <Link to={propertyUrl(city, { bhk: '3' })}>3 BHK Homes</Link>
                <Link to={propertyUrl(city, { category: 'Villa' })}>Villas</Link>
                <Link to={propertyUrl(city, { intent: 'plots' })}>Residential Plots</Link>
                <Link to={propertyUrl(city, { intent: 'commercial' })}>Commercial Spaces</Link>
              </>
            )}
            {activeTab === 'materials' && (
              <>
                <Link to="/materials?search=Cement">Cement</Link>
                <Link to="/materials?search=Steel">TMT Steel</Link>
                <Link to="/materials?search=Plywood">Plywood</Link>
                <Link to="/materials?search=Paints">Paints</Link>
              </>
            )}
            <Link to={`/services?category=Architects&city=${encodeURIComponent(city)}`}>
              {activeTab === 'services' ? 'Architects' : 'Interior Designers'}
            </Link>
            {activeTab === 'services' && (
              <>
                <Link to={`/services?category=Plumbers&city=${encodeURIComponent(city)}`}>
                  Plumbers
                </Link>
                <Link to={`/services?category=Electricians&city=${encodeURIComponent(city)}`}>
                  Electricians
                </Link>
              </>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
