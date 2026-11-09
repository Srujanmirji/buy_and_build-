import { useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';
import { LocationPickerModal } from '../../../shared/components/LocationPickerModal';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

const MODES = ['properties', 'materials', 'services'] as const;
type SearchMode = (typeof MODES)[number];
const SEARCH = {
  properties: {
    label: 'Properties',
    icon: 'home',
    placeholder: 'Search flats, villas, plots…',
    tags: [
      // The search page's own keys (property-filters.ts): `bhk`, `type`, `tab`.
      // `bedrooms` was ignored, so both BHK chips used to show every home.
      { label: '2 BHK Flats', to: '/properties/search?type=apartment&bhk=2' },
      { label: '3 BHK Flats', to: '/properties/search?type=apartment&bhk=3' },
      { label: 'Villas', to: '/properties/search?type=villa' },
      { label: 'Residential Plots', to: '/properties/search?tab=plots' },
      { label: 'Commercial Spaces', to: '/properties/search?tab=commercial' },
    ],
  },
  materials: {
    label: 'Materials',
    icon: 'box',
    placeholder: 'Search cement, steel, plywood…',
    tags: [
      { label: 'Cement', to: '/materials?search=Cement' },
      { label: 'TMT Steel', to: '/materials?search=Steel' },
      { label: 'Plywood', to: '/materials?search=Plywood' },
      { label: 'Paints', to: '/materials?search=Paint' },
    ],
  },
  services: {
    label: 'Services',
    icon: 'tool',
    placeholder: 'Search architects, plumbers, electricians…',
    tags: [
      { label: 'Architects', to: '/services?category=Architects' },
      { label: 'Contractors', to: '/services?category=Contractors' },
      { label: 'Electricians', to: '/services?category=Electricians' },
      { label: 'Plumbers', to: '/services?category=Plumbers' },
    ],
  },
} as const;

export function HeroSection() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useUrlFilter('marketplace', 'properties', MODES);
  const [searchQuery, setSearchQuery] = useUrlFilter('q', '');
  const place = useSelectedPlace();
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const changeTab = (mode: SearchMode) => setActiveTab(mode, { preventScrollReset: true });
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % 3
        : event.key === 'ArrowLeft'
          ? (index + 2) % 3
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 2
              : null;
    if (next === null) return;
    event.preventDefault();
    changeTab(MODES[next]);
    document.getElementById(`marketplace-tab-${MODES[next]}`)?.focus();
  };

  return (
    <>
      <section className="marketplace-hero" aria-labelledby="home-heading">
        <img
          className="marketplace-hero-art"
          src="/hero-architecture-1536.webp"
          srcSet="/hero-architecture-828.webp 828w, /hero-architecture-1536.webp 1536w"
          sizes="100vw"
          alt="Contemporary villa with steel, cement, plywood and paint ready to build"
          width="1536"
          height="1024"
          fetchPriority="high"
        />
        <div className="marketplace-hero-overlay" />
        <div className="marketplace-container marketplace-hero-content">
          <p className="marketplace-eyebrow">India’s 3-in-1 construction marketplace</p>
          <h1 id="home-heading">
            Build better.
            <br />
            Find faster.
            <br />
            <span>Live smarter.</span>
          </h1>
          <p className="marketplace-hero-description">
            Properties, construction materials and trusted local services — everything you need to
            build better, find faster and live smarter.
          </p>
        </div>
      </section>
      <div className="marketplace-container marketplace-search-wrap">
        <div className="marketplace-search-panel">
          {/* One indicator that travels between tabs, rather than an underline
              that vanishes from one and appears under the next: the eye follows
              it to the new tab. CSS transitions retarget from the current
              position, so a second click mid-slide redirects it smoothly. */}
          <div
            role="tablist"
            aria-label="Search marketplace"
            className="marketplace-search-tabs"
            style={{ ['--active-tab' as string]: MODES.indexOf(activeTab) }}
          >
            {MODES.map((mode, index) => (
              <button
                key={mode}
                id={`marketplace-tab-${mode}`}
                type="button"
                role="tab"
                aria-controls="marketplace-search"
                aria-selected={activeTab === mode}
                tabIndex={activeTab === mode ? 0 : -1}
                onClick={() => changeTab(mode)}
                onKeyDown={(event) => onTabKey(event, index)}
              >
                <MarketplaceIcon name={SEARCH[mode].icon} />
                <span>{SEARCH[mode].label}</span>
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="marketplace-search"
            aria-labelledby={`marketplace-tab-${activeTab}`}
          >
            <form
              className="marketplace-search-fields"
              onSubmit={(event) => {
                event.preventDefault();
                const query = new URLSearchParams();
                if (searchQuery.trim())
                  query.set(activeTab === 'materials' ? 'search' : 'q', searchQuery.trim());
                if (activeTab !== 'materials') query.set('city', placeLabel(place));
                navigate(`/${activeTab}?${query}`);
              }}
            >
              <div className="marketplace-search-input">
                <label htmlFor="home-search-input">What are you looking for?</label>
                <div>
                  <MarketplaceIcon name="search" />
                  <input
                    id="home-search-input"
                    value={searchQuery}
                    onChange={(event) =>
                      setSearchQuery(event.target.value, { preventScrollReset: true })
                    }
                    placeholder={SEARCH[activeTab].placeholder}
                    type="search"
                  />
                </div>
              </div>
              <div className="marketplace-search-location">
                <span id="home-location-label">
                  {activeTab === 'materials' ? 'Delivery location' : 'Location'}
                </span>
                <button
                  type="button"
                  aria-labelledby="home-location-label home-location-value"
                  onClick={() => setIsLocationModalOpen(true)}
                >
                  <MarketplaceIcon name="pin" />
                  <span id="home-location-value">{placeLabel(place)}</span>
                  <MarketplaceIcon name="chevron" />
                </button>
              </div>
              <button type="submit" className="marketplace-button">
                Search
                <MarketplaceIcon name="arrow" />
              </button>
            </form>
            <div className="marketplace-search-tags">
              <span>Popular:</span>
              {SEARCH[activeTab].tags.map((tag) => (
                <Link key={tag.label} to={tag.to}>
                  {tag.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </>
  );
}
