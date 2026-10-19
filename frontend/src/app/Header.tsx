import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { getStoredCity } from '../lib/locationStore';
import { useSession } from '../lib/sessionStore';
import { LocationPickerModal } from './LocationPickerModal';
import { PropertiesMegaMenu } from './PropertiesMegaMenu';
import { HomeBrand } from '../features/home/components/HomeBrand';
import { PropertyIcon } from '../features/properties/components/PropertyIcon';

export function Header() {
  const session = useSession();
  const [selectedCity, setSelectedCity] = useState(getStoredCity());
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isPropertiesMenuOpen, setIsPropertiesMenuOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === '/';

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
      data-site-header="desktop"
      onMouseLeave={() => setIsPropertiesMenuOpen(false)}
      className="hidden md:flex sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm w-full relative"
    >
      <div className="max-w-7xl mx-auto px-6 h-16 w-full flex items-center justify-between gap-6">
        {/* Left: Brand */}
        <div className="flex items-center gap-6 shrink-0">
          {isHome ? (
            <HomeBrand />
          ) : (
            <Link
              to="/"
              aria-label="Buy N Build"
              className="text-xl lg:text-2xl font-black font-heading text-slate-900 tracking-tight flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <span className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black text-lg shadow-sm shrink-0">
                🏠
              </span>
              <span className="text-slate-900 font-extrabold whitespace-nowrap leading-none">
                Buy N Build
              </span>
            </Link>
          )}
        </div>

        {/* Center: Primary Navigation Links */}
        <nav
          className="flex items-center gap-5 h-16 whitespace-nowrap"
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
                      `h-full flex items-center text-xs sm:text-sm font-semibold transition-colors border-b-2 px-1 gap-1 cursor-pointer ${
                        isActive || isPropertiesMenuOpen
                          ? 'border-amber-500 text-slate-950 font-bold'
                          : 'border-transparent text-slate-600 hover:text-slate-900'
                      }`
                    }
                  >
                    <span>{item.label}</span>
                    <span aria-hidden="true" className="text-[10px] text-slate-400">
                      ▼
                    </span>
                  </NavLink>
                </div>
              );
            }

            return (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `h-full flex items-center text-xs sm:text-sm font-semibold transition-colors border-b-2 px-1 ${
                    isActive
                      ? 'border-amber-500 text-slate-950 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Right Actions: Location, Sign In, Get Premium */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Location Selector Button */}
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            aria-label={`Current location: ${selectedCity}. Click to change or access location.`}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 px-3.5 py-1.5 rounded-full border border-slate-200 transition-all cursor-pointer shadow-2xs"
          >
            <span className="text-sm">{isHome ? <PropertyIcon name="pin" /> : '📍'}</span>
            <span className="font-extrabold">{selectedCity}</span>
            <span aria-hidden="true" className="text-[10px] text-slate-400 font-black">
              ⌄
            </span>
          </button>

          {isHome ? (
            <>
              <Link className="home-header-auth" to={session ? '/account' : '/auth'}>
                {session ? session.user.name.split(' ')[0] : 'Sign In'}
              </Link>
              <Link className="home-button" to="/account" aria-label="Go Premium">
                Get Premium
              </Link>
            </>
          ) : (
            <>
              {session ? (
                <Link to="/account">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                  >
                    {session.user.name.split(' ')[0]}
                  </Button>
                </Link>
              ) : (
                <Link to="/auth">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                  >
                    Sign In
                  </Button>
                </Link>
              )}

              <Link to="/account">
                <button
                  type="button"
                  aria-label="Go Premium"
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black px-4 py-2 rounded-full transition-colors shadow-xs cursor-pointer whitespace-nowrap"
                >
                  Get Premium
                </button>
              </Link>
            </>
          )}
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
