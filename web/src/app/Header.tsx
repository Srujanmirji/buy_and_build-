import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { getStoredCity } from '../lib/locationStore';
import { LocationPickerModal } from './LocationPickerModal';

export function Header() {
  const [selectedCity, setSelectedCity] = useState(getStoredCity());
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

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

  const navItems = [
    { to: '/properties', label: 'Properties' },
    { to: '/materials', label: 'Materials' },
    { to: '/services', label: 'Services' },
    { to: '/seller', label: 'Become a Seller' },
  ];

  return (
    <header className="hidden md:flex sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm w-full">
      <div className="max-w-7xl mx-auto px-6 h-16 w-full flex items-center justify-between gap-6">
        {/* Left: Brand */}
        <div className="flex items-center gap-6 shrink-0">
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
        </div>

        {/* Center: Primary Navigation Links */}
        <nav
          className="flex items-center gap-5 h-16 whitespace-nowrap"
          aria-label="Main Navigation"
        >
          {navItems.map((item) => (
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
          ))}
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
            <span className="text-sm">📍</span>
            <span className="font-extrabold">{selectedCity}</span>
            <span className="text-[10px] text-slate-400 font-black">↕</span>
          </button>

          <Link to="/auth">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              Sign In
            </Button>
          </Link>

          <Link to="/account">
            <button
              type="button"
              aria-label="Go Premium"
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black px-4 py-2 rounded-full transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              Get Premium
            </button>
          </Link>
        </div>
      </div>

      {/* Location Picker Modal */}
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        onSelectCity={(city) => setSelectedCity(city)}
      />
    </header>
  );
}
