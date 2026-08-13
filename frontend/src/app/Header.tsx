import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { getStoredCity } from '../lib/locationStore';
import { useSession } from '../lib/sessionStore';
import { LocationPickerModal } from './LocationPickerModal';
import { PropertiesMegaMenu } from './PropertiesMegaMenu';

function BrandMark() {
  return (
    <svg aria-hidden="true" className="h-9 w-9 text-brand-gold" fill="none" viewBox="0 0 40 40">
      <path
        d="M5 18.5 20 6l15 12.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.2"
      />
      <path
        d="M9.5 17.5v16h21v-16M16 33.5v-9h8v9"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="3.2"
      />
      <path d="M27.5 8.5v6" stroke="currentColor" strokeLinecap="round" strokeWidth="3.2" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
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

function ChevronIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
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

export function Header() {
  const session = useSession();
  const [selectedCity, setSelectedCity] = useState(getStoredCity);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isPropertiesMenuOpen, setIsPropertiesMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleLocationEvent = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setSelectedCity(customEvent.detail);
      }
    };
    window.addEventListener('buybuild:location-changed', handleLocationEvent);
    return () => {
      window.removeEventListener('buybuild:location-changed', handleLocationEvent);
    };
  }, []);

  // Close mega menu on route change
  useEffect(() => {
    setIsPropertiesMenuOpen(false);
  }, [location.pathname, location.search]);

  const navItems = [
    { to: '/properties', label: 'Properties', isMegaMenu: true },
    { to: '/materials', label: 'Materials', isMegaMenu: false },
    { to: '/services', label: 'Services', isMegaMenu: false },
    { to: '/seller', label: 'Become a Seller', isMegaMenu: false },
  ];

  return (
    <header
      onMouseLeave={() => setIsPropertiesMenuOpen(false)}
      className="relative sticky top-0 z-50 hidden w-full border-b border-outline-variant bg-white/95 backdrop-blur-xl md:flex"
    >
      <div className="mx-auto flex h-20 w-full max-w-[1440px] items-center justify-between gap-8 px-8 lg:px-10 xl:px-14">
        {/* Left: Brand */}
        <div className="flex items-center gap-6 shrink-0">
          <Link
            to="/"
            aria-label="Buy N Build"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-heading text-xl font-extrabold tracking-[-0.035em] text-brand-ink lg:text-2xl"
          >
            <BrandMark />
            <span className="whitespace-nowrap leading-none">Buy N Build</span>
          </Link>
        </div>

        {/* Center: Primary Navigation Links */}
        <nav
          className="flex h-20 items-center gap-7 whitespace-nowrap lg:gap-10"
          aria-label="Main Navigation"
        >
          {navItems.map((item) => {
            if (item.isMegaMenu) {
              return (
                <div
                  key={item.label}
                  className="h-full flex items-center relative"
                  onMouseEnter={() => setIsPropertiesMenuOpen(true)}
                >
                  <NavLink
                    to={item.to}
                    onClick={() => {
                      // Toggle mega menu on click
                      setIsPropertiesMenuOpen((prev) => !prev);
                    }}
                    className={({ isActive }) =>
                      `flex h-full cursor-pointer items-center gap-1 border-b-2 px-1 text-sm font-semibold transition-colors ${
                        isActive || isPropertiesMenuOpen
                          ? 'border-primary-container font-bold text-primary'
                          : 'border-transparent text-on-surface-variant hover:text-primary'
                      }`
                    }
                  >
                    <span>{item.label}</span>
                    <ChevronIcon />
                  </NavLink>
                </div>
              );
            }

            return (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `flex h-full items-center border-b-2 px-1 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'border-primary-container font-bold text-primary'
                      : 'border-transparent text-on-surface-variant hover:text-primary'
                  }`
                }
              >
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Right Actions: Location, Sign In, Get Premium */}
        <div className="flex shrink-0 items-center gap-3 lg:gap-4">
          {/* Location Selector Button */}
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            aria-label={`Current location: ${selectedCity}. Click to change or access location.`}
            className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-white px-3.5 text-xs font-bold text-on-surface transition-colors hover:border-primary-container/50 hover:text-primary lg:text-sm"
          >
            <span className="text-brand-green">
              <LocationIcon />
            </span>
            <span>{selectedCity}</span>
            <ChevronIcon />
          </button>

          {session ? (
            <Link to="/account">
              <Button
                variant="ghost"
                size="sm"
                className="text-sm font-semibold text-on-surface-variant hover:text-primary"
              >
                {session.user.name.split(' ')[0]}
              </Button>
            </Link>
          ) : (
            <Link to="/auth">
              <Button
                variant="ghost"
                size="sm"
                className="text-sm font-semibold text-on-surface-variant hover:text-primary"
              >
                Sign In
              </Button>
            </Link>
          )}

          <Link to="/account">
            <button
              type="button"
              aria-label="Go Premium"
              className="min-h-[44px] cursor-pointer whitespace-nowrap rounded-xl bg-primary-container px-5 text-sm font-extrabold text-brand-ink shadow-[0_8px_18px_rgba(11,35,24,0.16)] transition-all hover:-translate-y-0.5 hover:bg-primary-fixed-dim"
            >
              Get Premium
            </button>
          </Link>
        </div>
      </div>

      {/* Properties Mega Dropdown Menu */}
      <PropertiesMegaMenu
        selectedCity={selectedCity}
        isOpen={isPropertiesMenuOpen}
        onClose={() => setIsPropertiesMenuOpen(false)}
      />

      {/* Location Picker Modal */}
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        onSelectCity={(city) => setSelectedCity(city)}
      />
    </header>
  );
}
