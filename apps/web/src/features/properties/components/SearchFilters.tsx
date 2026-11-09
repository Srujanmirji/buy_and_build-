import { useId, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { budgetsFor } from '../budget-bands';
import {
  AREA_STOPS,
  AVAILABILITY_OPTIONS,
  BHK_OPTIONS,
  FILTER_KEYS,
  FURNISHING_OPTIONS,
  PARKING_OPTIONS,
  POSSESSION_OPTIONS,
  TENANT_FILTERS,
  filterStateFromParams,
  tabFromParams,
  POSTED_BY_FILTERS,
  toggleBhk,
  PG_FOR_FILTERS,
  SHARING_FILTERS,
} from '../property-filters';
import { formatArea } from '@buybuild/utils/formatters';
import { HOME_TYPES } from '../property-search';

interface Option {
  value: string;
  label: string;
}

/**
 * The results page's filters. Every control writes the URL, and the search
 * runs again from there, so a filtered page is a link that can be shared.
 *
 * Only filters the API can run are offered: what a field means depends on the
 * tab, so bedrooms vanish on plots and possession on rentals.
 */
export function SearchFilters() {
  const [params, setParams] = useSearchParams();
  const id = useId();
  const tab = tabFromParams(params);
  const isRent = tab === 'rent';
  const isPg = tab === 'pg';
  const isHome = tab === 'buy' || isRent;
  const state = filterStateFromParams(params);

  /** One change, back to page one. Replaces history: a filter is not a page. */
  function set(values: Record<string, string>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  function radios(name: string, legend: string, options: readonly Option[], value: string) {
    return group(
      legend,
      value !== '',
      options.map((option) => (
        <label key={option.value} className="property-filter-option">
          <input
            type="radio"
            name={`${id}-${name}`}
            checked={value === option.value}
            onChange={() => set({ [name]: option.value })}
          />
          {option.label}
        </label>
      )),
    );
  }

  /** A section that folds away; a dot on its heading says a filter is set inside. */
  function group(legend: string, isActive: boolean, body: ReactNode) {
    return (
      <details className="property-filter-group" open>
        <summary>
          {legend}
          {isActive && <span className="property-filter-dot" aria-label="(filter set)" />}
        </summary>
        <fieldset>
          <legend className="sr-only">{legend}</legend>
          {body}
        </fieldset>
      </details>
    );
  }

  function check(name: string, label: string, isOn: boolean) {
    return (
      <label className="property-filter-option">
        <input type="checkbox" checked={isOn} onChange={() => set({ [name]: isOn ? '' : '1' })} />
        {label}
      </label>
    );
  }

  /** One end of the area range. A choice that would cross the other end is not offered. */
  function areaSelect(name: 'minarea' | 'maxarea', label: string, anyLabel: string, value: string) {
    const other = Number(name === 'minarea' ? state.maxArea : state.minArea) || null;
    const stops = AREA_STOPS.filter((stop) =>
      other === null ? true : name === 'minarea' ? Number(stop) <= other : Number(stop) >= other,
    );
    return (
      <label className="property-filter-select">
        <span>{label}</span>
        <select value={value} onChange={(event) => set({ [name]: event.target.value })}>
          <option value="">{anyLabel}</option>
          {stops.map((stop) => (
            <option key={stop} value={stop}>
              {formatArea(Number(stop))}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const budgets = budgetsFor(isRent || isPg).map((band) => ({
    value: band.id === 'all' ? '' : band.id,
    label: band.id === 'all' ? 'Any budget' : band.label,
  }));

  return (
    <div className="property-filters">
      <div className="property-filters-head">
        <h2>Filters</h2>
        <button
          type="button"
          className="property-text-button"
          onClick={() =>
            set(Object.fromEntries([...FILTER_KEYS, 'budget', 'type'].map((key) => [key, ''])))
          }
        >
          Clear all
        </button>
      </div>

      {radios(`budget`, isPg ? 'Rent per bed' : isRent ? 'Monthly rent' : 'Budget', budgets, params.get('budget') ?? '')}

      {isPg && (
        <>
          {radios('pgfor', 'PG for', [{ value: '', label: 'Anyone' }, ...PG_FOR_FILTERS], state.pgFor)}
          {group(
            'Room',
            state.sharing !== '',
            SHARING_FILTERS.map((option) => {
              const isOn = state.sharing.split(',').includes(option.value);
              return (
                <label key={option.value} className="property-filter-option">
                  <input
                    type="checkbox"
                    checked={isOn}
                    onChange={() => set({ sharing: toggleBhk(state.sharing, option.value) })}
                  />
                  {option.label}
                </label>
              );
            }),
          )}
          {group('Food', state.foodOnly, check('food', 'Meals included', state.foodOnly))}
        </>
      )}

      {isHome &&
        radios(
          'type',
          'Property type',
          [{ value: '', label: 'All home types' }, ...HOME_TYPES],
          params.get('type') ?? '',
        )}

      {isHome &&
        group(
          'Bedrooms',
          state.bhk !== '',
          BHK_OPTIONS.map((option) => {
            const isOn = state.bhk.split(',').includes(option.value);
            return (
              <label key={option.value} className="property-filter-option">
                <input
                  type="checkbox"
                  checked={isOn}
                  onChange={() => set({ bhk: toggleBhk(state.bhk, option.value) })}
                />
                {option.label}
              </label>
            );
          }),
        )}

      {isHome && radios('furnishing', 'Furnishing', FURNISHING_OPTIONS, state.furnishing)}

      {isPg ? null : isRent
        ? radios(
            'available',
            'Available from',
            [{ value: '', label: 'Any time' }, ...AVAILABILITY_OPTIONS],
            state.available,
          )
        : radios(
            'possession',
            'Possession',
            [{ value: '', label: 'Any' }, ...POSSESSION_OPTIONS],
            state.possession,
          )}

      {isRent && (
        <>
          {radios(
            'tenant',
            'Open to',
            [{ value: '', label: 'Anyone' }, ...TENANT_FILTERS],
            state.tenant,
          )}
          {group(
            'House rules',
            state.petsOnly || state.nonVegOnly,
            <>
              {check('pets', 'Pets allowed', state.petsOnly)}
              {check('nonveg', 'Non-veg OK', state.nonVegOnly)}
            </>,
          )}
        </>
      )}

      {tab !== 'plots' && !isPg &&
        radios(
          'parking',
          'Parking',
          [{ value: '', label: 'Any' }, ...PARKING_OPTIONS],
          state.parking,
        )}

      {!isPg &&
        group(
          'Area',
          state.minArea !== '' || state.maxArea !== '',
          <div className="property-filter-area">
            {areaSelect('minarea', 'Min', 'No min', state.minArea)}
            {areaSelect('maxarea', 'Max', 'No max', state.maxArea)}
          </div>,
        )}

      {group('Photos', state.photosOnly, check('photos', 'With photos only', state.photosOnly))}

      {group(
        'Posted by and checks',
        state.ownerOnly || state.verifiedOnly || state.posted !== '',
        <>
          {POSTED_BY_FILTERS.map((option) => {
            const isOn = state.posted.split(',').includes(option.value);
            return (
              <label key={option.value} className="property-filter-option">
                <input
                  type="checkbox"
                  checked={isOn}
                  onChange={() => set({ posted: toggleBhk(state.posted, option.value) })}
                />
                {option.label}
              </label>
            );
          })}
          {check('owner', 'Owner listings only', state.ownerOnly)}
          {check('verified', 'Verified listings only', state.verifiedOnly)}
        </>,
      )}
    </div>
  );
}
