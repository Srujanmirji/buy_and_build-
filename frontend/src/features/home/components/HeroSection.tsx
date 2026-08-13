import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { getStoredCity } from '../../../lib/locationStore';

type SearchMode = 'properties' | 'materials' | 'services';

interface IconProps {
  className?: string;
}

function HomeIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="m3.5 10.7 8.5-7 8.5 7v9.1a.7.7 0 0 1-.7.7h-5.1v-6.2H9.3v6.2H4.2a.7.7 0 0 1-.7-.7v-9.1Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function BoxIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="m4 7.4 8-4.2 8 4.2v9.2l-8 4.2-8-4.2V7.4Zm0 0 8 4.3m8-4.3-8 4.3m0 9.1v-9.1"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function ToolIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="M14.6 6.1a4.8 4.8 0 0 0-6.2 6.2l-5.1 5.1a2.3 2.3 0 0 0 3.3 3.3l5.1-5.1a4.8 4.8 0 0 0 6.2-6.2l-3 3-3.3-.9-.9-3.3 2.9-3Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function SearchIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <circle cx="10.8" cy="10.8" r="6.6" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 16 4.2 4.2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function PinIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function ChevronIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="m7.5 9.5 4.5 4.5 4.5-4.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

const SEARCH_MODES: Array<{
  id: SearchMode;
  label: string;
  icon: ReactNode;
}> = [
  { id: 'properties', label: 'Properties', icon: <HomeIcon /> },
  { id: 'materials', label: 'Order Materials', icon: <BoxIcon /> },
  { id: 'services', label: 'Local Services', icon: <ToolIcon /> },
];

const CATEGORY_LINKS = [
  {
    label: 'Properties for Buy',
    link: '/properties?type=Buy',
    icon: <HomeIcon className="h-4 w-4" />,
  },
  {
    label: 'Properties for Rent',
    link: '/properties?type=Rent',
    icon: <HomeIcon className="h-4 w-4" />,
  },
  { label: 'Cement', link: '/materials?category=Cement', icon: <BoxIcon className="h-4 w-4" /> },
  { label: 'TMT Steel', link: '/materials?category=Steel', icon: <BoxIcon className="h-4 w-4" /> },
  {
    label: 'Architects',
    link: '/services?category=Architects',
    icon: <ToolIcon className="h-4 w-4" />,
  },
];

export function HeroSection() {
  const [activeTab, setActiveTab] = useState<SearchMode>('properties');
  const [searchQuery, setSearchQuery] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState(getStoredCity);

  useEffect(() => {
    const handleLocationChange = (event: Event) => {
      const locationEvent = event as CustomEvent<string>;
      if (locationEvent.detail) {
        setDeliveryLocation(locationEvent.detail);
      }
    };

    window.addEventListener('buybuild:location-changed', handleLocationChange);
    return () => window.removeEventListener('buybuild:location-changed', handleLocationChange);
  }, []);

  const destination =
    activeTab === 'properties'
      ? '/properties'
      : activeTab === 'materials'
        ? '/materials'
        : '/services';
  const searchLabel =
    activeTab === 'properties'
      ? 'Properties'
      : activeTab === 'materials'
        ? 'Materials'
        : 'Services';
  const placeholder =
    activeTab === 'properties'
      ? 'Search 2 BHK, villa, plot, commercial...'
      : activeTab === 'materials'
        ? 'Search cement, plywood, paint, hardware...'
        : 'Search architect, plumber, electrician...';

  return (
    <section className="relative isolate overflow-hidden border-b border-outline-variant bg-surface">
      <img
        src="/user_villa_bg.jpg"
        alt="Modern Indian villa with construction materials ready for delivery"
        className="hidden lg:block absolute inset-0 -z-10 h-full w-full object-cover object-center"
      />

      <div className="mx-auto grid min-h-[720px] max-w-[1440px] grid-cols-1 items-center px-5 py-12 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-16 xl:px-14">
        <div className="lg:col-span-6 xl:col-span-6">
          <h1 className="max-w-[610px] font-heading text-[3.15rem] font-extrabold leading-[0.98] tracking-[-0.055em] text-brand-ink sm:text-[4.5rem] lg:text-[4.85rem] xl:text-[5.35rem]">
            Build better.
            <br />
            Find faster.
            <br />
            Live smarter.
          </h1>

          <p className="mt-7 max-w-[520px] text-base font-medium leading-7 text-on-surface-variant sm:text-lg">
            India&apos;s premium 3-in-1 construction marketplace for property, materials, and
            trusted local services.
          </p>

          <div className="mt-9 max-w-[650px] overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-[0_20px_55px_rgba(11,35,24,0.12)]">
            <div
              role="tablist"
              aria-label="Search marketplace"
              className="grid grid-cols-3 border-b border-outline-variant px-3 sm:px-4"
            >
              {SEARCH_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === mode.id}
                  onClick={() => setActiveTab(mode.id)}
                  className={`relative flex min-h-[66px] items-center justify-center gap-2 px-2 text-xs font-bold transition-colors sm:justify-start sm:px-4 sm:text-sm ${
                    activeTab === mode.id
                      ? 'text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary-container sm:after:inset-x-4'
                      : 'text-on-surface-variant hover:text-primary'
                  }`}
                >
                  <span className="hidden sm:block">{mode.icon}</span>
                  <span>{mode.label}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_170px_auto] sm:p-4">
              <label className="flex min-h-[52px] items-center gap-3 rounded-xl border border-outline-variant bg-white px-4 text-on-surface transition-shadow focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-container/15">
                <SearchIcon className="h-5 w-5 shrink-0" />
                <span className="sr-only">Search {searchLabel}</span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={placeholder}
                  className="min-w-0 flex-1 bg-transparent text-sm font-medium text-on-surface placeholder:text-slate-500 focus:outline-none"
                />
              </label>

              <label className="flex min-h-[52px] items-center gap-2 rounded-xl border border-outline-variant bg-white px-3 text-on-surface transition-shadow focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-container/15">
                <PinIcon className="h-5 w-5 shrink-0" />
                <span className="sr-only">Delivery location</span>
                <select
                  value={deliveryLocation}
                  onChange={(event) => setDeliveryLocation(event.target.value)}
                  className="min-w-0 flex-1 appearance-none bg-transparent text-sm font-bold focus:outline-none"
                >
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Hubballi–Dharwad">Hubballi–Dharwad</option>
                  <option value="Bengaluru">Bengaluru</option>
                </select>
                <ChevronIcon className="h-4 w-4 shrink-0 text-on-surface-variant" />
              </label>

              <Link
                to={`${destination}${searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : ''}`}
                className="inline-flex min-h-[52px] items-center justify-center whitespace-nowrap rounded-xl bg-primary-container px-6 text-sm font-extrabold text-brand-ink shadow-[0_8px_18px_rgba(11,35,24,0.16)] transition-all hover:-translate-y-0.5 hover:bg-primary-fixed-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-2"
              >
                Search {searchLabel}
              </Link>
            </div>
          </div>

          <div className="mt-4 flex max-w-[650px] flex-wrap gap-2">
            {CATEGORY_LINKS.map((category) => (
              <Link
                key={category.label}
                to={category.link}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-outline-variant bg-white/90 px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:border-primary-container/40 hover:text-primary"
              >
                {category.icon}
                <span>{category.label}</span>
              </Link>
            ))}
          </div>

          <div className="mt-9 overflow-hidden rounded-2xl border border-outline-variant bg-white lg:hidden">
            <img
              src="/user_villa_bg.jpg"
              alt=""
              className="aspect-[16/10] h-full w-full object-cover object-right"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
