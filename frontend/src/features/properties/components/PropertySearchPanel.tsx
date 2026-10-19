import { useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  BUDGETS,
  RENT_BUDGETS,
  PROPERTY_CITIES,
  SEARCH_TABS,
  propertyCategory,
  searchIntent,
  canonicalSearch,
} from '../property-search';
import { PropertyIcon } from './PropertyIcon';

export function PropertySearchPanel({ city }: { city: string }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(propertyCategory(params) || params.get('budget')),
  );
  const form = useRef<HTMLFormElement>(null);
  const intent = searchIntent(params);
  function update(values: Record<string, string>, showResults = true) {
    const next = canonicalSearch(params);
    next.set('city', city);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    navigate(`/properties?${next}${showResults ? '#recommendations' : ''}`, {
      preventScrollReset: !showResults,
    });
  }
  return (
    <div className="property-search-wrap property-container">
      <section className="property-search-panel" aria-label="Find a property">
        <div className="property-search-tabs" role="group" aria-label="Property search category">
          {SEARCH_TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={intent === id}
              onClick={() => {
                const data = form.current ? new FormData(form.current) : null;
                update(
                  {
                    city: String(data?.get('city') || city),
                    q: String(data?.get('q') || ''),
                    intent: id,
                    category: '',
                    possession: '',
                    budget: '',
                  },
                  false,
                );
              }}
            >
              {label}
            </button>
          ))}
          <a className="property-search-post" href="/seller">
            Post Property <span>Free</span>
          </a>
        </div>
        <form
          className="property-search-form"
          data-expanded={advancedOpen}
          ref={form}
          key={location.search}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            update({
              city: String(data.get('city')),
              q: String(data.get('q') || ''),
              category: String(data.get('category') || ''),
              budget: String(data.get('budget') || ''),
              intent,
            });
          }}
        >
          <label className="property-search-control">
            <span>Location</span>
            <span>
              <PropertyIcon name="pin" />
              <select name="city" defaultValue={city}>
                {[...new Set([...PROPERTY_CITIES, city])].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </span>
          </label>
          <label className="property-search-control property-query">
            <span>Locality, project or landmark</span>
            <span>
              <PropertyIcon name="search" />
              <input
                name="q"
                type="search"
                defaultValue={params.get('q') || params.get('search') || ''}
                placeholder="Locality or project"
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
            <label className="property-search-control">
              <span>Property type</span>
              <span>
                <PropertyIcon name="home" />
                <select name="category" defaultValue={propertyCategory(params)}>
                  <option value="">All property types</option>
                  <option>Apartment</option>
                  <option value="Villa">Independent house / Villa</option>
                  <option>Plot</option>
                  <option>Commercial</option>
                </select>
              </span>
            </label>
            <label className="property-search-control">
              <span>Budget{intent === 'rent' ? ' (monthly)' : ''}</span>
              <span>
                <span aria-hidden="true">₹</span>
                <select name="budget" defaultValue={params.get('budget') || ''}>
                  <option value="">Any budget</option>
                  {(intent === 'rent' ? RENT_BUDGETS : BUDGETS).map((budget) => (
                    <option value={budget.id} key={budget.id}>
                      {budget.label}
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
        {[1, 2, 3, 4].map((bhk) => (
          <button
            key={bhk}
            type="button"
            aria-pressed={params.get('bhk') === String(bhk)}
            onClick={() => update({ bhk: params.get('bhk') === String(bhk) ? '' : String(bhk) })}
          >
            {bhk === 4 ? '4+' : bhk} BHK
          </button>
        ))}
        {[
          { key: 'possession', value: 'ready', label: 'Ready to Move' },
          { key: 'possession', value: 'construction', label: 'Under Construction' },
          { key: 'furnished', value: '1', label: 'Furnished' },
          { key: 'owner', value: '1', label: 'Owner Listings' },
          { key: 'verified', value: '1', label: 'Verified Properties' },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={params.get(item.key) === item.value}
            onClick={() =>
              update({ [item.key]: params.get(item.key) === item.value ? '' : item.value })
            }
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
