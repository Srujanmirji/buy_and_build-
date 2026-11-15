import { useEffect, useRef, useState } from 'react';
import { listDistrictAreas } from '../../../shared/api/geo.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';

type AreaState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; areas: string[] };

/**
 * Areas inside the city picked in the header, nearest first.
 *
 * The header already says which city; offering other cities here again only
 * gave two places to disagree. This narrows within it instead. Selected areas
 * stay at the top so a choice never scrolls out of sight.
 */
export function AreaFilter({
  selected,
  onToggle,
  onCityChange,
  withAreas = true,
}: {
  selected: string[];
  onToggle: (area: string) => void;
  /** Called when the header city changes, so stale areas can be cleared. */
  onCityChange: () => void;
  /** False where the search has no area filter: only the city is shown. */
  withAreas?: boolean;
}) {
  const place = useSelectedPlace();
  const city = placeLabel(place);
  const [state, setState] = useState<AreaState>({ status: 'loading' });
  const [attempt, retry] = useState(0);
  const [open, setOpen] = useState(false);
  const dropdown = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const previousCity = useRef(city);
  const clearStale = useRef(onCityChange);
  clearStale.current = onCityChange;

  useEffect(() => {
    if (previousCity.current !== city) {
      previousCity.current = city;
      clearStale.current();
    }
    if (!withAreas) return;
    let current = true;
    setState({ status: 'loading' });
    listDistrictAreas(place)
      .then((result) => {
        if (current) setState({ status: 'ready', areas: result.areas });
      })
      .catch((cause: unknown) => {
        if (current)
          setState({
            status: 'error',
            message: cause instanceof Error ? cause.message : 'Could not load the areas.',
          });
      });
    return () => {
      current = false;
    };
    // The city and its point are what change the answer, not the object.
  }, [city, place.latitude, place.longitude, attempt, withAreas]);

  // The panel closes like any menu: Escape, or a click anywhere else.
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !dropdown.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const heading = 'Location';
  const cityBox = (
    <p className="svc-location-city">
      <span className="svc-location-name">
        <MarketplaceIcon name="pin" className="svc-meta-icon" />
        {city}
      </span>
      <small>Change the city at the top of the page</small>
    </p>
  );
  if (!withAreas) {
    return (
      <fieldset className="service-filter-panel">
        <legend>{heading}</legend>
        {cityBox}
      </fieldset>
    );
  }
  if (state.status === 'loading') {
    return (
      <fieldset className="service-filter-panel" aria-busy="true">
        <legend>{heading}</legend>
        <div className="service-area-skeleton animate-pulse" role="status">
          <span />
          <span />
          <span />
          <span className="sr-only">Loading areas near you…</span>
        </div>
      </fieldset>
    );
  }
  if (state.status === 'error') {
    return (
      <fieldset className="service-filter-panel">
        <legend>{heading}</legend>
        <p className="service-area-message" role="alert">
          {state.message}
        </p>
        <button type="button" className="service-show-more" onClick={() => retry((n) => n + 1)}>
          Try again
        </button>
      </fieldset>
    );
  }
  if (state.areas.length === 0) {
    return (
      <fieldset className="service-filter-panel">
        <legend>{heading}</legend>
        <p className="service-area-message">
          No areas are listed for {city}. Results cover the whole city.
        </p>
      </fieldset>
    );
  }

  const needle = query.trim().toLowerCase();
  const matching = state.areas.filter((area) => area.toLowerCase().includes(needle));
  // Chosen areas first, so a choice never scrolls out of sight.
  const listed = [
    ...matching.filter((area) => selected.includes(area)),
    ...matching.filter((area) => !selected.includes(area)),
  ];
  const summary =
    selected.length === 0
      ? 'All nearby areas'
      : selected.length === 1
        ? selected[0]
        : `${selected.length} areas selected`;
  return (
    <fieldset className="service-filter-panel">
      <legend>{heading}</legend>
      <p className="svc-location-city">
        <span className="svc-location-name">
          <MarketplaceIcon name="pin" className="svc-meta-icon" />
          {city}
        </span>
        <small>Change the city at the top of the page</small>
      </p>
      <div className="svc-area-dropdown" ref={dropdown}>
        <button
          type="button"
          className="svc-area-trigger"
          aria-expanded={open}
          aria-controls="area-options"
          onClick={() => setOpen(!open)}
        >
          <span>{summary}</span>
          <MarketplaceIcon name="chevron" className="svc-area-chevron" />
        </button>
        {open ? (
          <div className="svc-area-panel" id="area-options">
            <label className="service-area-search">
              <span className="sr-only">Search areas in {city}</span>
              <input
                type="search"
                value={query}
                autoFocus
                placeholder={`Search ${state.areas.length} areas`}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <p className="service-area-hint">Nearest to you first</p>
            <div className="svc-area-options">
              {listed.map((area) => (
                <label className="service-filter-option" key={area}>
                  <input
                    type="checkbox"
                    checked={selected.includes(area)}
                    onChange={() => onToggle(area)}
                  />
                  {area}
                </label>
              ))}
              {needle && matching.length === 0 ? (
                <p className="service-area-message">No area matches “{query.trim()}”.</p>
              ) : null}
            </div>
            <div className="svc-area-panel-actions">
              <button
                type="button"
                disabled={selected.length === 0}
                onClick={() => selected.forEach((area) => onToggle(area))}
              >
                Clear
              </button>
              <button type="button" className="svc-area-done" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {selected.length > 1 ? (
        <div className="svc-area-chips">
          {selected.map((area) => (
            <button
              type="button"
              key={area}
              aria-label={`Remove ${area}`}
              onClick={() => onToggle(area)}
            >
              {area} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}
