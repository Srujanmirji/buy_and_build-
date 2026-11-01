import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { ExpertSearchResult, ProviderSearchResult } from '@buybuild/contracts/types';
import { zExpertSearchResult, zExpertType } from '@buybuild/contracts/schemas';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { searchProviders } from '../providers-search.api';
import { catalogue, serviceCall } from '../services.api';
import {
  CheckboxFilters,
  ReferenceProfessionalCard,
  ReferenceServicesNav,
  ServicesBanner,
} from './ReferenceServices';
import '../services-reference.css';

const executionTypes = [
  ['electricians', 'Electrician'],
  ['plumbers', 'Plumber'],
  ['carpenters', 'Carpenter'],
  ['painting', 'Painter'],
  ['hvac', 'HVAC technician'],
  ['masonry', 'Mason'],
  ['contractors', 'Civil contractor'],
  ['waterproofing', 'Waterproofing applicator'],
  ['flooring', 'Tile setter'],
  ['marble_installers', 'Marble installer'],
  ['false_ceiling', 'False ceiling installer'],
  ['pop_installers', 'POP installer'],
  ['fabrication', 'Metal fabricator'],
  ['interiors', 'Interior contractor'],
  ['solar', 'Solar technician'],
  ['cctv', 'CCTV technician'],
  ['pest_control', 'Pest control technician'],
  ['gardening', 'Gardener'],
  ['landscapers', 'Landscaper'],
  ['roofing', 'Roofing'],
  ['aluminium_fabrication', 'Aluminium fabricator'],
  ['elevators', 'Elevator services'],
  ['doors_windows', 'Glass window installer'],
].map(([value, label]) => ({ value, label }));
const cities = [
  'Hubballi',
  'Dharwad',
  'Bengaluru',
  'Belagavi',
  'Mysuru',
  'Mumbai',
  'Pune',
  'Surat',
  'Ahmedabad',
];
const split = (value: string | null) => value?.split(',').filter(Boolean) ?? [];

export function ReferenceDirectory({ expert }: { expert: boolean }) {
  const [params, setParams] = useSearchParams();
  const [providers, setProviders] = useState<ProviderSearchResult>({ items: [], total: 0 });
  const [experts, setExperts] = useState<ExpertSearchResult>({ items: [], total: 0 });
  const [categories, setCategories] = useState(executionTypes);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0),
    [filtersOpen, setFiltersOpen] = useState(false);
  const key = params.toString(),
    typeKey = expert ? 'type' : 'category';
  const offset = Math.max(0, Math.min(9990, Number(params.get('offset') ?? 0) || 0));
  const size = 10,
    grid = expert && params.get('view') !== 'list';
  useEffect(() => {
    if (expert) return;
    let current = true;
    catalogue()
      .then((data) => {
        if (current) {
          const all = data.categories
            .filter((category) => category.slug !== 'expert_advisory')
            .map((category) => ({ value: category.slug, label: category.name }));
          setCategories(executionTypes.filter((item) => all.some((c) => c.value === item.value)));
        }
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [expert]);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams(key);
    query.delete('view');
    const request = expert
      ? serviceCall(`/experts?${query}`, zExpertSearchResult).then((data) => {
          if (current) setExperts(data);
        })
      : searchProviders({
          city: query.get('city') || undefined,
          category: query.get('category') || executionTypes.map((item) => item.value).join(','),
          q: query.get('q') || undefined,
          sort: query.get('sort') || 'recent',
          limit: size,
          offset: Math.max(0, Math.min(9990, Number(query.get('offset') ?? 0) || 0)),
        }).then((data) => {
          if (current) setProviders(data);
        });
    request
      .catch((err: unknown) => {
        if (current) setError(err instanceof Error ? err.message : 'Could not load professionals.');
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [key, expert, attempt]);
  const update = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        if (name !== 'offset' && name !== 'view') next.delete('offset');
        return next;
      },
      { replace: true },
    );
  const toggle = (name: string, value: string) => {
    const values = split(params.get(name));
    update(
      name,
      (values.includes(value) ? values.filter((item) => item !== value) : [...values, value]).join(
        ',',
      ),
    );
  };
  const total = expert ? experts.total : providers.total;
  const count = expert ? experts.items.length : providers.items.length;
  const options = expert
    ? zExpertType.options.map((value) => ({ value, label: value }))
    : categories;
  return (
    <div className="services-reference">
      <ReferenceServicesNav />
      <ServicesBanner expert={expert} />
      <div className="service-directory-content">
        <div className="service-results-toolbar">
          <div>
            <p role="status">
              <strong>{total}</strong> professionals found
            </p>
            <small>
              {loading
                ? 'Finding professionals…'
                : `Showing ${count ? offset + 1 : 0}–${offset + count} of ${total} results`}
            </small>
          </div>
          <div className="service-toolbar-controls">
            <button
              className="service-button service-button-outline service-mobile-filter"
              onClick={() => setFiltersOpen(!filtersOpen)}
              aria-expanded={filtersOpen}
            >
              Filters
            </button>
            <label>
              Sort by
              <select
                value={params.get('sort') ?? (expert ? 'latest' : 'recent')}
                onChange={(e) => update('sort', e.target.value)}
              >
                <option value={expert ? 'latest' : 'recent'}>Latest</option>
                <option value={expert ? 'rating' : 'rating'}>Highest rated</option>
                {expert ? (
                  <>
                    <option value="fee_asc">Price: low to high</option>
                    <option value="fee_desc">Price: high to low</option>
                  </>
                ) : (
                  <>
                    <option value="lowest_rating">Lowest rated</option>
                    <option value="experience">Most experienced</option>
                  </>
                )}
              </select>
            </label>
            {expert ? (
              <div className="service-view-toggle">
                <button
                  aria-label="Grid view"
                  aria-pressed={grid}
                  onClick={() => update('view', 'grid')}
                >
                  ▦
                </button>
                <button
                  aria-label="List view"
                  aria-pressed={!grid}
                  onClick={() => update('view', 'list')}
                >
                  ☷
                </button>
              </div>
            ) : null}
          </div>
        </div>
        {!expert ? (
          <div className="service-entitlement-strip">
            Connect directly with professionals. Contact reveals use your monthly allowance; work is
            paid directly to the provider.
          </div>
        ) : null}
        <div className="service-directory-columns">
          <aside
            className={`service-directory-filters${filtersOpen ? ' service-filters-open' : ''}`}
            aria-label="Professional filters"
          >
            <div className="service-filter-reset">
              <strong>Filters</strong>
              <button type="button" onClick={() => setParams({})}>
                Reset all
              </button>
              <button
                className="service-filter-close"
                aria-label="Close filters"
                onClick={() => setFiltersOpen(false)}
              >
                ×
              </button>
            </div>
            <CheckboxFilters
              heading={expert ? 'Expert type' : 'Service type'}
              options={options}
              selected={split(params.get(typeKey))}
              onChange={(value) => toggle(typeKey, value)}
              moreLabel={expert ? 'expert types' : 'service types'}
            />
            <CheckboxFilters
              heading="Location"
              options={[...new Set([...cities, ...split(params.get('city'))])].map((value) => ({
                value,
                label: value,
              }))}
              selected={split(params.get('city'))}
              onChange={(value) => toggle('city', value)}
              moreLabel="locations"
            />
            {expert ? (
              <form
                className="service-filter-panel service-price-filter"
                key={`${params.get('minPricePaise')}-${params.get('maxPricePaise')}`}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget),
                    next = new URLSearchParams(params);
                  const minimum = String(form.get('min') ?? ''),
                    maximum = String(form.get('max') ?? '');
                  if (minimum && maximum && Number(minimum) > Number(maximum)) {
                    event.currentTarget
                      .querySelector<HTMLInputElement>('[name=max]')
                      ?.setCustomValidity('Maximum must be at least the minimum.');
                    event.currentTarget.reportValidity();
                    return;
                  }
                  for (const [name, field] of [
                    ['minPricePaise', minimum],
                    ['maxPricePaise', maximum],
                  ]) {
                    if (field) next.set(name, String(parseRupeesToPaise(field)));
                    else next.delete(name);
                  }
                  next.delete('offset');
                  setParams(next);
                }}
              >
                <h2>Consultation fee</h2>
                <div>
                  <label>
                    Minimum fee (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      name="min"
                      onChange={(event) =>
                        event.currentTarget.form
                          ?.querySelector<HTMLInputElement>('[name=max]')
                          ?.setCustomValidity('')
                      }
                      placeholder="Min"
                      defaultValue={
                        params.has('minPricePaise') ? Number(params.get('minPricePaise')) / 100 : ''
                      }
                    />
                  </label>
                  <span>–</span>
                  <label>
                    Maximum fee (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      name="max"
                      placeholder="Max"
                      onChange={(e) => e.currentTarget.setCustomValidity('')}
                      defaultValue={
                        params.has('maxPricePaise') ? Number(params.get('maxPricePaise')) / 100 : ''
                      }
                    />
                  </label>
                </div>
                <button className="service-button service-button-primary">Apply price range</button>
              </form>
            ) : null}
          </aside>
          <section
            className="service-directory-results"
            aria-label={expert ? 'Expert results' : 'Service provider results'}
          >
            <label className="service-directory-search">
              <span aria-hidden="true">⌕</span>
              <span className="sr-only">{expert ? 'Search experts' : 'Search providers'}</span>
              <input
                maxLength={expert ? 160 : 120}
                placeholder={
                  expert
                    ? 'Search experts by name, service or specialization…'
                    : 'Search providers by name or locality…'
                }
                value={params.get('q') ?? ''}
                onChange={(event) => update('q', event.target.value)}
              />
            </label>
            {error ? (
              <div className="service-result-state" role="alert">
                <p>{error}</p>
                <button
                  className="service-button service-button-outline"
                  onClick={() => retry((n) => n + 1)}
                >
                  Try again
                </button>
              </div>
            ) : loading ? (
              <div className="service-card-grid" role="status">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="service-loading-card animate-pulse" />
                ))}
                <span className="sr-only">Loading professionals…</span>
              </div>
            ) : count === 0 ? (
              <div className="service-result-state">
                <h2>
                  {expert ? 'No experts match these filters.' : 'No providers match these filters.'}
                </h2>
                <p>Try another location or clear a filter to see more professionals.</p>
                <button
                  className="service-button service-button-outline"
                  onClick={() => setParams({})}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className={grid ? 'service-card-grid' : 'service-card-list'}>
                {expert
                  ? experts.items.map((entry) => (
                      <ReferenceProfessionalCard
                        key={entry.provider.id}
                        expert
                        provider={entry.provider}
                        profile={entry.profile}
                        fee={entry.consultationFeePaise}
                      />
                    ))
                  : providers.items.map((provider) => (
                      <ReferenceProfessionalCard
                        key={provider.id}
                        provider={provider}
                        expert={false}
                      />
                    ))}
              </div>
            )}
            <div className="service-directory-pagination">
              <p>
                {count ? offset + 1 : 0}–{offset + count} of {total}
              </p>
              <div>
                <button
                  className="service-button service-button-outline"
                  disabled={offset === 0}
                  onClick={() =>
                    update('offset', String(Math.max(0, offset - (expert ? 12 : size))))
                  }
                >
                  ← Previous
                </button>
                <span>
                  {Math.floor(offset / (expert ? 12 : size)) + 1} /{' '}
                  {Math.max(1, Math.ceil(total / (expert ? 12 : size)))}
                </span>
                <button
                  className="service-button service-button-outline"
                  disabled={offset + (expert ? 12 : size) >= total}
                  onClick={() => update('offset', String(offset + (expert ? 12 : size)))}
                >
                  Next →
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
