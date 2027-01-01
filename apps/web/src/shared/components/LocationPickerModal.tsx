import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Place, PlaceSuggestion } from '@buybuild/contracts/types';
import { placeLabel, setStoredPlace, useSelectedPlace } from '../stores/location.store';
import { detectMyPlace, suggestPlaces } from '../api/geo.api';
import { Button } from '@buybuild/ui/Button';
import { MarketplaceIcon } from './MarketplaceIcon';
import { PincodeStep } from './PincodeStep';
import { useIsOrderingOpen } from '../hooks/use-materials-ordering';
import { ICON_TIP } from '../lib/icon-tip';

interface LocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCity?: (city: string) => void;
}

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;

export function LocationPickerModal({ isOpen, onClose, onSelectCity }: LocationPickerModalProps) {
  const isOrdering = useIsOrderingOpen();
  const currentPlace = useSelectedPlace();
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [isDetecting, setIsDetecting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  /** A place picked by name, waiting for the buyer's own pincode in it. */
  const [namedPlace, setNamedPlace] = useState<PlaceSuggestion | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  /**
   * Searches the server's pincode table rather than filtering five hard-coded
   * cities. Debounced, so typing a six-digit pincode is one request not six.
   */
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      // The search this replaces no longer reports back.
      setIsSearching(false);
      return;
    }

    let isCurrent = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsSearching(true);
      suggestPlaces(trimmed, controller.signal)
        .then((found) => {
          if (!isCurrent) return;
          setResults(found);
          setSearchError('');
        })
        .catch((cause: unknown) => {
          // Not the same thing as "no such place": if the server is
          // unreachable, saying "check the spelling" sends the user hunting for
          // a typo that isn't there.
          if (!isCurrent) return;
          setResults([]);
          setSearchError(
            cause instanceof Error ? cause.message : 'Could not search places right now.',
          );
        })
        .finally(() => {
          if (isCurrent) setIsSearching(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // A native modal dialog: the browser keeps Tab inside it and closes it on Escape.
  useLayoutEffect(() => {
    if (!isOpen) return;
    setNamedPlace(null);

    // Move focus into the dialog and hand it back to whatever opened it, so a
    // keyboard or screen-reader user is not left on the page behind.
    const opener = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.showModal();
    // preventScroll matters: focusing an element scrolls it into view, which
    // nudged the now-scrollable overlay down and clipped the dialog's top edge
    // by the exact amount the centring had given it.
    modalRef.current?.focus({ preventScroll: true });

    // Stop the page behind from scrolling under the overlay.
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = originalOverflow;
      dialog?.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelect = (place: Place) => {
    setStoredPlace(place);
    if (onSelectCity) onSelectCity(placeLabel(place));
    onClose();
  };

  /**
   * A typed pincode is exact. A name is a whole city, so its pincode is only a
   * stand-in, which matters for sellers but not to a page choosing a city.
   */
  const handlePick = (place: PlaceSuggestion) => {
    if (onSelectCity || /^\d+$/.test(searchQuery.trim())) handleSelect(place);
    else setNamedPlace(place);
  };

  /**
   * Declining location leaves the location alone.
   *
   * The previous version resolved with 'Hubballi–Dharwad' on refusal and stored
   * it, so saying no to the browser prompt silently moved you 500km. A refusal
   * now says so and the user types a pincode instead.
   */
  const handleDetectLocation = async () => {
    setIsDetecting(true);
    setStatusMessage('Asking your browser where you are…');
    try {
      const place = await detectMyPlace();
      setStatusMessage(`${placeLabel(place)}, ${place.state} — ${place.pincode}`);
      handleSelect(place);
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : 'Could not read your location. Enter a pincode.',
      );
    } finally {
      setIsDetecting(false);
    }
  };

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
    <dialog
      ref={dialogRef}
      aria-labelledby="location-modal-title"
      className="fixed inset-0 z-50 m-0 h-full max-h-none w-full max-w-none overflow-y-auto border-0 p-0 text-inherit bg-slate-900/60 dark:bg-[#040C12]/65 backdrop-blur-sm backdrop:bg-transparent"
      data-testid="location-picker-modal"
      onClose={(event) => {
        // Closed by the browser (Escape). A close that was opened again since is not one.
        if (!event.currentTarget.open) onClose();
      }}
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
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MarketplaceIcon name="pin" className="h-5 w-5 shrink-0" />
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
              data-tip="Close"
              className={`relative -mr-3 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors ${ICON_TIP}`}
            >
              <MarketplaceIcon name="close" className="h-5 w-5" />
            </button>
          </div>

          {namedPlace ? (
            <PincodeStep
              place={namedPlace}
              onBack={() => {
                setNamedPlace(null);
                modalRef.current?.focus({ preventScroll: true });
              }}
              onChoose={handleSelect}
            />
          ) : (
            <>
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
                      <MarketplaceIcon name="locate" className="h-4 w-4 shrink-0" />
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

              <div className="relative">
                <MarketplaceIcon name="search" className="h-3.5 w-3.5 shrink-0 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search a city, area or 6-digit pincode…"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition"
                />
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block px-1">
                  {searchQuery.trim().length >= MIN_QUERY_LENGTH ? 'Matching places' : 'Your location'}
                </span>

                <div className="space-y-1">
                  {isSearching && (
                    <p role="status" className="text-xs text-slate-500 text-center py-4 font-medium">
                      Searching…
                    </p>
                  )}

                  {!isSearching &&
                    results.map((place) => {
                      const isSelected = currentPlace.pincode === place.pincode;
                      return (
                        <button
                          key={`${place.pincode}-${place.label}`}
                          type="button"
                          onClick={() => handlePick(place)}
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition cursor-pointer ${
                            isSelected
                              ? 'border-amber-500 bg-amber-50/60 font-black text-slate-900 shadow-sm'
                              : 'border-slate-100 bg-white hover:bg-slate-50 text-slate-700 font-semibold'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <MarketplaceIcon
                              name={isSelected ? 'pin' : 'building'}
                              className="h-5 w-5 shrink-0 text-slate-600"
                            />
                            <div>
                              <span className="text-xs font-extrabold text-slate-900 block">
                                {place.label}
                              </span>
                              <span className="text-[10px] text-slate-500 font-medium">
                                Pin {place.pincode}
                              </span>
                            </div>
                          </div>
                          {isOrdering && !place.isDeliverable && (
                            <span className="text-[10px] font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">
                              No delivery yet
                            </span>
                          )}
                        </button>
                      );
                    })}

                  {!isSearching && searchQuery.trim().length < MIN_QUERY_LENGTH && (
                    <div className="w-full p-3 rounded-xl border border-amber-500 bg-amber-50/60 flex items-center gap-3">
                      <MarketplaceIcon name="pin" className="h-5 w-5 shrink-0 text-amber-700" />
                      <div>
                        <span className="text-xs font-extrabold text-slate-900 block">
                          {placeLabel(currentPlace)}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {currentPlace.state} &bull; Pin {currentPlace.pincode}
                        </span>
                      </div>
                    </div>
                  )}

                  {!isSearching && searchError && (
                    <p
                      role="alert"
                      data-testid="location-search-error"
                      className="text-xs font-bold text-error bg-error-container/40 border border-error/30 rounded-xl p-2.5 text-center"
                    >
                      {searchError}
                    </p>
                  )}

                  {!isSearching &&
                    !searchError &&
                    searchQuery.trim().length >= MIN_QUERY_LENGTH &&
                    results.length === 0 && (
                      <p className="text-xs text-slate-500 text-center py-4 font-medium">
                        {/^\d+$/.test(searchQuery.trim()) && searchQuery.trim().length < 6
                          ? 'Keep typing — a pincode is six digits.'
                          : 'No matching place. Check the spelling, or try the pincode.'}
                      </p>
                    )}
                </div>
              </div>
            </>
          )}

          <div className="pt-2 border-t border-slate-100 text-center">
            <p className="text-[11px] text-slate-400 font-medium">
              Location choice updates material sellers &amp; local service availability.
            </p>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
