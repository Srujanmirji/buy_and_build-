import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  CITIES_LIST,
  getStoredCity,
  setStoredCity,
  detectBrowserLocation,
  type CityOption,
} from '../lib/locationStore';
import { Button } from '@buybuild/ui/Button';

interface LocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCity?: (city: string) => void;
}

export function LocationPickerModal({ isOpen, onClose, onSelectCity }: LocationPickerModalProps) {
  const [currentCity, setCurrentCity] = useState<string>(getStoredCity());
  const [searchQuery, setSearchQuery] = useState('');
  const [isDetecting, setIsDetecting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleLocationEvent = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setCurrentCity(customEvent.detail);
      }
    };
    window.addEventListener('buybuild:location-changed', handleLocationEvent);
    return () => {
      window.removeEventListener('buybuild:location-changed', handleLocationEvent);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    // Move focus into the dialog and hand it back to whatever opened it, so a
    // keyboard or screen-reader user is not left on the page behind.
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // preventScroll matters: focusing an element scrolls it into view, which
    // nudged the now-scrollable overlay down and clipped the dialog's top edge
    // by the exact amount the centring had given it.
    modalRef.current?.focus({ preventScroll: true });

    // Stop the page behind from scrolling under the overlay.
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = originalOverflow;
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelect = (cityName: string) => {
    setStoredCity(cityName);
    setCurrentCity(cityName);
    if (onSelectCity) onSelectCity(cityName);
    onClose();
  };

  const handleDetectLocation = async () => {
    setIsDetecting(true);
    setStatusMessage('Accessing location via GPS...');
    try {
      const result = await detectBrowserLocation();
      setCurrentCity(result.cityName);
      if (onSelectCity) onSelectCity(result.cityName);
      setStatusMessage(
        result.isApprox
          ? `📍 Location updated to ${result.cityName}`
          : `🎯 GPS location detected: ${result.cityName}`,
      );
      setTimeout(() => {
        setIsDetecting(false);
        onClose();
      }, 700);
    } catch {
      setStatusMessage('Unable to access GPS. Please select a city manually.');
      setIsDetecting(false);
    }
  };

  const filteredCities = CITIES_LIST.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.state.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.pincode.includes(searchQuery),
  );

  return createPortal(
    // Portalled to <body> on purpose. The header carries backdrop-filter, and
    // any filter/transform on an ancestor makes THAT element the containing
    // block for position:fixed descendants — so rendering in place trapped this
    // overlay inside the 72px header rather than the viewport, and the dialog
    // spilled off the top of the screen.
    //
    // The overlay scrolls, not the flex box. `items-center` alone centres the
    // dialog until it grows taller than the window, at which point it overflows
    // equally top and bottom and the top half becomes unreachable — you cannot
    // scroll above a flex container's start. `min-h-full` inside a scrollable
    // parent keeps it centred when it fits and scrollable when it does not.
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm"
      data-testid="location-picker-modal"
    >
      <div
        className="flex min-h-full items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={modalRef}
          tabIndex={-1}
          className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 text-left space-y-4 p-5 sm:p-6 focus:outline-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-modal-title"
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">📍</span>
              <div>
                <h2
                  id="location-modal-title"
                  className="font-heading font-black text-lg text-slate-900"
                >
                  Select Your Market Location
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Set location to filter materials, properties &amp; trade services
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close location modal"
              className="text-slate-400 hover:text-slate-700 text-lg font-bold p-1 rounded-lg hover:bg-slate-100 transition-colors"
            >
              ✕
            </button>
          </div>

          {/* Detect My Location Primary Action Button */}
          <div className="space-y-2">
            <Button
              type="button"
              variant="primary"
              onClick={handleDetectLocation}
              disabled={isDetecting}
              className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3.5 border-none shadow-sm flex items-center justify-center gap-2"
            >
              {isDetecting ? (
                <>
                  <span className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Accessing Location...</span>
                </>
              ) : (
                <>
                  <span className="text-base">🎯</span>
                  <span>Detect My Location (GPS)</span>
                </>
              )}
            </Button>

            {statusMessage && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 text-xs font-semibold text-center">
                {statusMessage}
              </div>
            )}
          </div>

          {/* City Search Bar */}
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
              🔍
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city, state, or pincode..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all"
            />
          </div>

          {/* Popular Cities List */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block px-1">
              Major Marketplace Hubs
            </span>

            <div className="space-y-1">
              {filteredCities.map((city: CityOption) => {
                const isSelected = currentCity === city.name;
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => handleSelect(city.name)}
                    className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/60 font-black text-slate-900 shadow-sm'
                        : 'border-slate-100 bg-white hover:bg-slate-50 text-slate-700 font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-lg">{isSelected ? '📍' : '🏢'}</span>
                      <div>
                        <span className="text-xs font-extrabold text-slate-900 block">
                          {city.name}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {city.state} &bull; Pin {city.pincode}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="text-xs font-black text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full">
                        ✓ Active
                      </span>
                    )}
                  </button>
                );
              })}

              {filteredCities.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4 font-medium">
                  No matching cities found. Try searching for Hyderabad, Hubballi, Bengaluru, or
                  Mumbai.
                </p>
              )}
            </div>
          </div>

          {/* Footer info */}
          <div className="pt-2 border-t border-slate-100 text-center">
            <p className="text-[11px] text-slate-400 font-medium">
              Location choice updates material delivery zones &amp; local service availability.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
