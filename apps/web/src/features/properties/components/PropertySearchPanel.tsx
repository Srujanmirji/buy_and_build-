import { Fragment, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { LocationPickerModal } from '../../../shared/components/LocationPickerModal';
import { budgetsFor } from '../../../shared/lib/budget-bands';
import {
  AVAILABILITY_OPTIONS,
  BHK_OPTIONS,
  FILTER_KEYS,
  FURNISHING_OPTIONS,
  PARKING_OPTIONS,
  POSSESSION_OPTIONS,
  TENANT_FILTERS,
  activeFilterCount,
  filterStateFromParams,
  tabFromParams,
  toggleBhk,
  PG_FOR_FILTERS,
  SHARING_FILTERS,
} from '../../../shared/lib/property-filters';
import { HOME_TYPES, SEARCH_TABS } from '../property-search';
import { PropertyIcon } from './PropertyIcon';

/** Keys a tab change clears: each means something different, or nothing, on the other tab. */
const TAB_SPECIFIC = ['type', 'budget', 'bhk', 'furnishing', 'possession', 'parking', 'available', 'tenant', 'pets', 'nonveg', 'pgfor', 'food', 'sharing', 'for', 'bathrooms', 'facing', 'txn', 'ownership', 'amenities', 'amenany', 'minfloor', 'maxfloor', 'age', 'rera'];

interface PropertySearchPanelProps {
  city: string;
  /** The results page shows filters in its sidebar, so the panel drops its chips there. */
  showQuickFilters?: boolean;
}

export function PropertySearchPanel({ city, showQuickFilters = true }: PropertySearchPanelProps) {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [isLocationOpen, setIsLocationOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(params.get('type') || params.get('budget')),
  );
  const tab = tabFromParams(params);
  const isHome = tab === 'buy' || tab === 'rent';

  /**
   * Writes the search into the URL — the loader reads it from there. A search
   * goes to the results page; a tab or city change keeps the visitor where
   * they are. Either way the list starts again at page one.
   */
  function update(values: Record<string, string>, showResults = true, clear: string[] = []) {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const key of clear) next.delete(key);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    navigate(`${showResults ? '/properties/search' : location.pathname}?${next}`, {
      preventScrollReset: !showResults,
    });
  }

  const state = filterStateFromParams(params);
  const activeCount = activeFilterCount(state);
  const toggle = (key: string, value: string) =>
    update({ [key]: params.get(key) === value ? '' : value });

  const chips = [
    ...(isHome
      ? BHK_OPTIONS.map((option) => ({
          label: option.label,
          pressed: state.bhk.split(',').includes(option.value),
          toggle: () => update({ bhk: toggleBhk(state.bhk, option.value) }),
        }))
      : []),
    ...(tab === 'pg'
      ? [
          ...PG_FOR_FILTERS.map((option) => ({
            label: option.label,
            pressed: state.pgFor === option.value,
            toggle: () => toggle('pgfor', option.value),
          })),
          ...SHARING_FILTERS.map((option) => ({
            label: option.label,
            pressed: state.sharing.split(',').includes(option.value),
            toggle: () => update({ sharing: toggleBhk(state.sharing, option.value) }),
          })),
          { label: 'Meals included', pressed: state.foodOnly, toggle: () => toggle('food', '1') },
        ]
      : tab === 'rent'
      ? AVAILABILITY_OPTIONS.map((option) => ({
          label: option.label,
          pressed: state.available === option.value,
          toggle: () => toggle('available', option.value),
        }))
      : POSSESSION_OPTIONS.map((option) => ({
          label: option.label,
          pressed: state.possession === option.value,
          toggle: () => toggle('possession', option.value),
        }))),
    ...(tab !== 'plots' && tab !== 'pg'
      ? PARKING_OPTIONS.map((option) => ({
          label: option.label,
          pressed: state.parking === option.value,
          toggle: () => toggle('parking', option.value),
        }))
      : []),
    ...(tab === 'rent'
      ? [
          ...TENANT_FILTERS.map((option) => ({
            label: option.label,
            pressed: state.tenant === option.value,
            toggle: () => toggle('tenant', option.value),
          })),
          { label: 'Pets allowed', pressed: state.petsOnly, toggle: () => toggle('pets', '1') },
          { label: 'Non-veg OK', pressed: state.nonVegOnly, toggle: () => toggle('nonveg', '1') },
        ]
      : []),
    { label: 'Owner listings', pressed: state.ownerOnly, toggle: () => toggle('owner', '1') },
    { label: 'Verified', pressed: state.verifiedOnly, toggle: () => toggle('verified', '1') },
    { label: 'With photos', pressed: state.photosOnly, toggle: () => toggle('photos', '1') },
  ];

  return (
    <div className="property-search-wrap property-container" data-variant={showQuickFilters ? 'hero' : 'bar'}>
      <section className="property-search-panel" aria-label="Find a property">
        <div className="property-search-tabs" role="group" aria-label="Property search category">
          {SEARCH_TABS.map(([id, label]) => (
            <Fragment key={id}>
              <button
                type="button"
                aria-pressed={tab === id}
                onClick={() => update({ tab: id === 'buy' ? '' : id }, false, TAB_SPECIFIC)}
              >
                {label}
              </button>
              {/* New launches are projects at the launch stage, on their own page. */}
              {id === 'rent' && (
                <Link className="property-search-tab-link" to="/properties/projects?construction=upcoming">
                  New Launch
                </Link>
              )}
            </Fragment>
          ))}
          <Link className="property-search-tab-link" to="/properties/projects">
            Projects
          </Link>
          <a className="property-search-post" href="/properties/post">
            Post Property <span>Free</span>
          </a>
        </div>
        <form
          className="property-search-form"
          data-expanded={advancedOpen}
          key={location.search}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            update({
              city,
              q: String(data.get('q') || '').trim(),
              ...(isHome ? { type: String(data.get('type') || '') } : {}),
              budget: String(data.get('budget') || ''),
            });
          }}
        >
          <div className="property-search-control">
            <span id="property-search-location">Location</span>
            <button
              type="button"
              aria-labelledby="property-search-location property-search-city"
              onClick={() => setIsLocationOpen(true)}
            >
              <PropertyIcon name="pin" />
              <span id="property-search-city">{city}</span>
            </button>
          </div>
          <label className="property-search-control property-query">
            <span>Up to 3 localities (use commas), or a project</span>
            <span>
              <PropertyIcon name="search" />
              <input
                name="q"
                type="search"
                defaultValue={params.get('q') || ''}
                placeholder="e.g. Vidyanagar"
              />
            </span>
          </label>
          <button
            className="property-search-more"
            type="button"
            aria-expanded={advancedOpen}
            aria-controls="property-search-advanced"
            onClick={() => setAdvancedOpen(!advancedOpen)}
          >
            <PropertyIcon name="filter" />
            More filters
            <PropertyIcon name="chevron" />
          </button>
          <div
            className="property-search-advanced"
            id="property-search-advanced"
            data-open={advancedOpen}
          >
            {isHome && (
              <label className="property-search-control">
                <span>Property type</span>
                <span>
                  <PropertyIcon name="home" />
                  <select name="type" defaultValue={params.get('type') || ''}>
                    <option value="">All home types</option>
                    {HOME_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            )}
            <label className="property-search-control">
              <span>Budget{tab === 'rent' ? ' (monthly)' : tab === 'pg' ? ' (per bed)' : ''}</span>
              <span>
                <span aria-hidden="true">₹</span>
                <select name="budget" defaultValue={params.get('budget') || ''}>
                  {budgetsFor(tab === 'rent' || tab === 'pg').map((band) => (
                    <option value={band.id === 'all' ? '' : band.id} key={band.id}>
                      {band.id === 'all' ? 'Any budget' : band.label}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          </div>
          <button className="property-primary-button" type="submit">
            <PropertyIcon name="search" />
            Search
          </button>
        </form>
      </section>
      {showQuickFilters && (
      <>
      <div className="property-quick-heading">
        <span>Refine your search</span>
        <button
          type="button"
          className="property-text-button property-filter-toggle"
          aria-expanded={filtersOpen}
          aria-controls="property-quick-filters"
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <PropertyIcon name="filter" />
          Filters
        </button>
      </div>
      <div
        className="property-quick-filters"
        id="property-quick-filters"
        data-open={filtersOpen}
        role="group"
        aria-label="Quick property filters"
      >
        {/* First, not last: a filter switched on by a shared link may sit out of sight. */}
        {activeCount > 0 && (
          <button
            type="button"
            className="property-clear-filters"
            onClick={() => update({}, false, FILTER_KEYS)}
          >
            Clear filters ({activeCount})
          </button>
        )}
        {chips.map((chip) => (
          <button key={chip.label} type="button" aria-pressed={chip.pressed} onClick={chip.toggle}>
            {chip.label}
          </button>
        ))}
        {isHome && (
          <select
            aria-label="Furnishing"
            data-active={Boolean(state.furnishing)}
            value={state.furnishing}
            onChange={(event) => update({ furnishing: event.target.value })}
          >
            {FURNISHING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </div>
      </>
      )}
      <LocationPickerModal
        isOpen={isLocationOpen}
        onClose={() => setIsLocationOpen(false)}
        onSelectCity={(next) => update({ city: next }, false)}
      />
    </div>
  );
}
