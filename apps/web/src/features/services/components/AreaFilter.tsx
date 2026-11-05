import { useEffect, useRef, useState } from 'react';
import { listDistrictAreas } from '../../../shared/api/geo.api';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';

const SHOWN = 6;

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
}: {
  selected: string[];
  onToggle: (area: string) => void;
  /** Called when the header city changes, so stale areas can be cleared. */
  onCityChange: () => void;
}) {
  const place = useSelectedPlace();
  const city = placeLabel(place);
  const [state, setState] = useState<AreaState>({ status: 'loading' });
  const [attempt, retry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const previousCity = useRef(city);
  const clearStale = useRef(onCityChange);
  clearStale.current = onCityChange;

  useEffect(() => {
    if (previousCity.current !== city) {
      previousCity.current = city;
      clearStale.current();
    }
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
  }, [city, place.latitude, place.longitude, attempt]);

  const heading = `Area in ${city}`;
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
  const rest = matching.filter((area) => !selected.includes(area));
  const shown = [
    ...selected,
    ...(expanded || needle ? rest : rest.slice(0, Math.max(0, SHOWN - selected.length))),
  ];
  return (
    <fieldset className="service-filter-panel">
      <legend>{heading}</legend>
      <p className="service-area-hint">Nearest to you first</p>
      <label className="service-area-search">
        <span className="sr-only">Search areas in {city}</span>
        <input
          type="search"
          value={query}
          placeholder={`Search ${state.areas.length} areas`}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div
        className={
          expanded || needle ? 'service-area-list service-area-list-open' : 'service-area-list'
        }
      >
        {shown.map((area) => (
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
      {!needle && rest.length > SHOWN - selected.length ? (
        <button
          type="button"
          className="service-show-more"
          aria-expanded={expanded}
          aria-label={expanded ? 'Fewer areas' : 'More areas'}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show less ⌃' : `Show all ${state.areas.length} areas ⌄`}
        </button>
      ) : null}
    </fieldset>
  );
}
