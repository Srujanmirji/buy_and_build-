import { useId } from 'react';
import { useSearchParams } from 'react-router';
import { budgetsFor } from '../budget-bands';
import {
  AVAILABILITY_OPTIONS,
  BHK_OPTIONS,
  FILTER_KEYS,
  FURNISHING_OPTIONS,
  PARKING_OPTIONS,
  POSSESSION_OPTIONS,
  TENANT_FILTERS,
  filterStateFromParams,
  tabFromParams,
  toggleBhk,
} from '../property-filters';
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
    return (
      <fieldset className="property-filter-group">
        <legend>{legend}</legend>
        {options.map((option) => (
          <label key={option.value} className="property-filter-option">
            <input
              type="radio"
              name={`${id}-${name}`}
              checked={value === option.value}
              onChange={() => set({ [name]: option.value })}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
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

  const budgets = budgetsFor(isRent).map((band) => ({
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

      {radios(`budget`, isRent ? 'Monthly rent' : 'Budget', budgets, params.get('budget') ?? '')}

      {isHome &&
        radios(
          'type',
          'Property type',
          [{ value: '', label: 'All home types' }, ...HOME_TYPES],
          params.get('type') ?? '',
        )}

      {isHome && (
        <fieldset className="property-filter-group">
          <legend>Bedrooms</legend>
          <div className="property-filter-pills">
            {BHK_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={state.bhk.split(',').includes(option.value)}
                onClick={() => set({ bhk: toggleBhk(state.bhk, option.value) })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {isHome && radios('furnishing', 'Furnishing', FURNISHING_OPTIONS, state.furnishing)}

      {isRent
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
          <fieldset className="property-filter-group">
            <legend>House rules</legend>
            {check('pets', 'Pets allowed', state.petsOnly)}
            {check('nonveg', 'Non-veg OK', state.nonVegOnly)}
          </fieldset>
        </>
      )}

      {tab !== 'plots' &&
        radios(
          'parking',
          'Parking',
          [{ value: '', label: 'Any' }, ...PARKING_OPTIONS],
          state.parking,
        )}

      <fieldset className="property-filter-group">
        <legend>Posted by and checks</legend>
        {check('owner', 'Owner listings only', state.ownerOnly)}
        {check('verified', 'Verified listings only', state.verifiedOnly)}
      </fieldset>
    </div>
  );
}
