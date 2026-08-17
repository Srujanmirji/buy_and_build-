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
  mobileLabel: string;
  icon: ReactNode;
}> = [
  { id: 'properties', label: 'Properties', mobileLabel: 'Properties', icon: <HomeIcon /> },
  { id: 'materials', label: 'Order Materials', mobileLabel: 'Materials', icon: <BoxIcon /> },
  { id: 'services', label: 'Local Services', mobileLabel: 'Services', icon: <ToolIcon /> },
];

// Suggestions follow the chosen tab. A shopper on Materials has no use for
// "Properties for Rent", and mixing all three made the row read as decoration
// rather than a shortcut.
//
// Materials uses ?search= because that is the only param MaterialsPage reads
// today, so these genuinely filter. The property and service params are the
// shapes those pages should read — see the note in the module docblock.
const CATEGORY_LINKS: Record<
  SearchMode,
  Array<{ label: string; link: string; icon: ReactNode }>
> = {
  properties: [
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
    { label: 'Plots', link: '/properties?category=Plot', icon: <HomeIcon className="h-4 w-4" /> },
    {
      label: 'New Projects',
      link: '/properties?category=New',
      icon: <HomeIcon className="h-4 w-4" />,
    },
    {
      label: 'Commercial',
      link: '/properties?category=Commercial',
      icon: <HomeIcon className="h-4 w-4" />,
    },
  ],
  materials: [
    { label: 'Cement', link: '/materials?search=Cement', icon: <BoxIcon className="h-4 w-4" /> },
    { label: 'TMT Steel', link: '/materials?search=Steel', icon: <BoxIcon className="h-4 w-4" /> },
    { label: 'Plywood', link: '/materials?search=Plywood', icon: <BoxIcon className="h-4 w-4" /> },
    { label: 'Paints', link: '/materials?search=Paint', icon: <BoxIcon className="h-4 w-4" /> },
    { label: 'Electrical', link: '/materials?search=Wire', icon: <BoxIcon className="h-4 w-4" /> },
  ],
  services: [
    {
      label: 'Architects',
      link: '/services?category=Architects',
      icon: <ToolIcon className="h-4 w-4" />,
    },
    {
      label: 'Plumbers',
      link: '/services?category=Plumbers',
      icon: <ToolIcon className="h-4 w-4" />,
    },
    {
      label: 'Electricians',
      link: '/services?category=Electricians',
      icon: <ToolIcon className="h-4 w-4" />,
    },
    {
      label: 'Contractors',
      link: '/services?category=Contractors',
      icon: <ToolIcon className="h-4 w-4" />,
    },
  ],
};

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
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[68%_center] opacity-55 lg:object-center lg:opacity-100"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-surface/30 via-surface/55 to-surface/80 lg:hidden" />

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center px-4 py-8 sm:min-h-[720px] sm:px-8 sm:py-12 lg:grid-cols-12 lg:px-10 lg:py-16 xl:px-14">
        <div className="lg:col-span-6 xl:col-span-6">
          <h1 className="max-w-[610px] font-heading text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.05em] text-brand-ink min-[375px]:text-[2.65rem] sm:text-[4.5rem] sm:leading-[0.98] sm:tracking-[-0.055em] lg:text-[4.85rem] xl:text-[5.35rem]">
            Build better.
            <br />
            Find faster.
            <br />
            Live smarter.
          </h1>

          <p className="mt-5 max-w-[520px] text-sm font-medium leading-6 text-on-surface-variant sm:mt-7 sm:text-lg sm:leading-7">
            India&apos;s premium 3-in-1 construction marketplace for property, materials, and
            trusted local services.
          </p>

          <div className="mt-6 max-w-[650px] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-[0_12px_32px_rgba(9,38,52,0.1)] sm:mt-9 sm:rounded-2xl sm:shadow-[0_20px_55px_rgba(9,38,52,0.12)]">
            <div
              role="tablist"
              aria-label="Search marketplace"
              className="grid grid-cols-3 border-b border-outline-variant px-2 sm:px-4"
            >
              {SEARCH_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-label={mode.label}
                  aria-selected={activeTab === mode.id}
                  onClick={() => setActiveTab(mode.id)}
                  className={`relative flex min-h-[54px] items-center justify-center gap-1 whitespace-nowrap px-1 text-[11px] font-bold leading-tight transition-colors sm:min-h-[66px] sm:justify-start sm:gap-2 sm:px-4 sm:text-sm ${
                    activeTab === mode.id
                      ? 'text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary sm:after:inset-x-4'
                      : 'text-on-surface-variant hover:text-primary'
                  }`}
                >
                  <span className="hidden sm:block">{mode.icon}</span>
                  <span className="sm:hidden">{mode.mobileLabel}</span>
                  <span className="hidden sm:inline">{mode.label}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-2 p-2.5 sm:grid-cols-[minmax(0,1fr)_170px_auto] sm:p-4">
              <label className="flex min-h-[48px] items-center gap-2.5 rounded-xl border border-outline-variant bg-white px-3 text-on-surface transition-shadow focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-container/15 sm:min-h-[52px] sm:gap-3 sm:px-4">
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

              <label className="flex min-h-[48px] items-center gap-2 rounded-xl border border-outline-variant bg-white px-3 text-on-surface transition-shadow focus-within:border-primary-container focus-within:ring-2 focus-within:ring-primary-container/15 sm:min-h-[52px]">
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
                className="inline-flex min-h-[48px] items-center justify-center whitespace-nowrap rounded-xl bg-primary px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(0,78,114,0.2)] transition-all hover:-translate-y-0.5 hover:bg-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-[52px] sm:px-6"
              >
                Search {searchLabel}
              </Link>
            </div>
          </div>

          <div className="mt-3 flex max-w-[650px] flex-wrap gap-1.5 sm:mt-4 sm:gap-2">
            {CATEGORY_LINKS[activeTab].map((category) => (
              <Link
                key={category.label}
                to={category.link}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-outline-variant bg-white/90 px-2.5 text-[11px] font-semibold text-on-surface-variant transition-colors hover:border-primary-container/40 hover:text-primary sm:min-h-[36px] sm:gap-2 sm:px-3 sm:text-xs"
              >
                {category.icon}
                <span>{category.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
