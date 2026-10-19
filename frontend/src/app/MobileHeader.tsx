import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { getStoredCity } from '../lib/locationStore';
import { LocationPickerModal } from './LocationPickerModal';
import { HomeBrand } from '../features/home/components/HomeBrand';
import { PropertyIcon } from '../features/properties/components/PropertyIcon';

export function MobileHeader() {
  const isHome = useLocation().pathname === '/';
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

  return (
    <header
      data-site-header="mobile"
      className="flex md:hidden sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm w-full px-4 h-14 items-center justify-between"
    >
      {isHome ? (
        <HomeBrand />
      ) : (
        <Link
          to="/"
          className="text-lg font-black font-heading text-slate-900 tracking-tight flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <span className="w-7 h-7 rounded bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs shrink-0">
            🏠
          </span>
          <span className="text-slate-900 font-extrabold whitespace-nowrap">Buy N Build</span>
        </Link>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsLocationModalOpen(true)}
          aria-label={`Current location: ${selectedCity}. Click to change or access location.`}
          className="inline-flex items-center gap-1 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-900 text-[11px] font-extrabold rounded-full border border-slate-200 cursor-pointer"
        >
          <span>{isHome ? <PropertyIcon name="pin" /> : '📍'}</span>
          <span>{selectedCity}</span>
          <span className="text-[9px] text-slate-400 font-black">↕</span>
        </button>

        <Link
          to="/auth"
          aria-label="Sign in"
          className="p-1.5 text-slate-700 hover:bg-slate-100 rounded-full transition-colors font-bold text-xs"
        >
          {isHome ? <PropertyIcon name="user" /> : '🔑'}
        </Link>
      </div>

      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        onSelectCity={(city) => setSelectedCity(city)}
      />
    </header>
  );
}
