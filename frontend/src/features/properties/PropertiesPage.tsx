import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getStoredCity, setStoredCity } from '../../lib/locationStore';
import { useSession } from '../../lib/sessionStore';
import { PROPERTY_LISTINGS } from './fixtures';
import { filterProperties, propertyUrl } from './property-search';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { PropertyHeroCarousel } from './components/PropertyHeroCarousel';
import { PropertySearchPanel } from './components/PropertySearchPanel';
import { PropertyCard } from './components/PropertyCard';
import { PropertyDiscovery } from './components/PropertyDiscovery';
import { PropertyIcon } from './components/PropertyIcon';

function PropertyRecommendations() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const storageKey = `buybuild_property_shortlist_${session?.user.id || 'guest'}`;
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(value)
        ? value.filter(
            (id): id is string =>
              typeof id === 'string' && PROPERTY_LISTINGS.some((item) => item.id === id),
          )
        : [];
    } catch {
      return [];
    }
  });
  const [saveError, setSaveError] = useState('');
  const hasSearch = [...params.keys()].some(
    (key) => !['listing', 'articles', 'saved'].includes(key),
  );
  const results = (
    hasSearch ? filterProperties(PROPERTY_LISTINGS, params) : PROPERTY_LISTINGS
  ).filter((item) => params.get('saved') !== '1' || saved.includes(item.id));
  function save(id: string) {
    const next = saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
      setSaveError('');
    } catch {
      setSaveError('Your shortlist could not be saved. Enable browser storage and try again.');
    }
  }
  return (
    <section
      className="property-section property-recommendations"
      id="recommendations"
      aria-labelledby="property-results-title"
    >
      <div className="property-results">
        <div className="property-section-heading">
          <div>
            <h2 id="property-results-title">
              {params.get('saved') === '1'
                ? 'Your saved properties'
                : hasSearch
                  ? 'Properties matching your search'
                  : 'Recommended properties'}
            </h2>
            <p>
              {hasSearch
                ? `${results.length} matching sample ${results.length === 1 ? 'listing' : 'listings'}`
                : 'Explore the available sample listings from Hubballi.'}
            </p>
          </div>
          <Link className="property-text-link" to="/properties#recommendations">
            {hasSearch || params.has('saved') ? 'Clear filters' : 'View all properties'}
            <PropertyIcon name="arrow" />
          </Link>
        </div>
        <p className="property-data-note">
          Demo inventory · Listings, verification badges and prices are samples, not live offers.
        </p>
        {saveError && (
          <p className="property-error" role="alert">
            {saveError}
          </p>
        )}
        {results.length ? (
          <div className="property-card-grid">
            {results.map((property) => {
              const next = new URLSearchParams(params);
              next.set('listing', property.id);
              return (
                <PropertyCard
                  key={property.id}
                  property={property}
                  href={`/properties?${next}`}
                  saved={saved.includes(property.id)}
                  onSave={() => save(property.id)}
                />
              );
            })}
          </div>
        ) : (
          <div className="property-empty" role="status">
            <PropertyIcon name="search" />
            <h3>No properties match this search yet.</h3>
            <p>
              {params.has('possession') ||
              params.has('furnished') ||
              ['projects', 'new-launch'].includes(params.get('intent') || '')
                ? 'Possession, furnishing and project data are not connected yet. Try a city, property type or budget instead.'
                : 'Try another city or remove a filter. The current sample inventory is in Hubballi.'}
            </p>
            <Link className="property-outline-button" to="/properties#recommendations">
              Browse sample listings
              <PropertyIcon name="arrow" />
            </Link>
          </div>
        )}
      </div>
      <aside className="property-account-panel" aria-label="Property account">
        <div className="property-account-heading">
          <span className="property-avatar">
            <PropertyIcon name="user" />
          </span>
          <h2>{session ? `Welcome, ${session.user.name}` : 'Welcome, guest'}</h2>
        </div>
        <p>
          {session
            ? `Your account city: ${session.user.city}`
            : 'Sign in to manage your Buy N Build account.'}
        </p>
        <Link className="property-primary-button" to={session ? '/account' : '/auth'}>
          {session ? 'Go to my account' : 'Login / Register'}
        </Link>
        <ul>
          <li>
            <PropertyIcon name="heart" />
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams();
                next.set('saved', '1');
                setParams(next);
              }}
            >
              Saved on this device ({saved.length})
            </button>
          </li>
          <li>
            <PropertyIcon name="shield" />
            Contact details stay private
          </li>
          <li>
            <PropertyIcon name="search" />
            Refine and share your search
          </li>
          <li>
            <PropertyIcon name="home" />
            <Link to="/seller">List your property</Link>
          </li>
        </ul>
        <small>Property alerts and comparison are not available yet.</small>
      </aside>
    </section>
  );
}

export function PropertiesPage() {
  const [params, setParams] = useSearchParams();
  const session = useSession();
  const city = params.get('city') || getStoredCity();
  const urlCity = params.get('city');
  const selectedProperty =
    PROPERTY_LISTINGS.find((item) => item.id === params.get('listing')) || null;
  const [contactMessage, setContactMessage] = useState('');
  useEffect(() => {
    document.title = 'Properties for Buy & Rent — Buy N Build';
  }, []);
  useEffect(() => {
    if (urlCity) setStoredCity(urlCity);
  }, [urlCity]);
  return (
    <div data-testid="properties-page">
      <PropertyHeroCarousel city={city} />
      <div id="property-search">
        <PropertySearchPanel city={city} />
      </div>
      <div className="property-container property-discovery">
        <PropertyRecommendations key={session?.user.id || 'guest'} />
        <PropertyDiscovery city={city} />
      </div>
      {params.has('listing') && !selectedProperty && (
        <div className="property-container property-empty" role="alert">
          This listing is not available.{' '}
          <Link to={propertyUrl(city)}>Return to property search</Link>
        </div>
      )}
      <PropertyDetailModal
        property={selectedProperty}
        isOpen={Boolean(selectedProperty)}
        contactMessage={contactMessage}
        onClose={() => {
          const next = new URLSearchParams(params);
          next.delete('listing');
          setParams(next);
          setContactMessage('');
        }}
        onRevealContact={() =>
          setContactMessage(
            session
              ? 'Contact reveal is not connected yet. An authenticated server response is required before this contact can be shown.'
              : 'Sign in to request contact access. Contact reveal requires an authenticated server response.',
          )
        }
      />
    </div>
  );
}
