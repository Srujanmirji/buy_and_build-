import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ExpertSearchResult, ProviderSearchResult } from '@buybuild/contracts/types';
import { zExpertSearchResult } from '@buybuild/contracts/schemas';
import { searchProviders } from '../providers-search.api';
import { serviceCall } from '../services.api';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { LOCKED_CONTACT, exampleProviders, showExampleProviders } from '../provider-contact';
import { DirectoryFilters, splitParam } from './DirectoryFilters';
import {
  ReferenceProfessionalCard,
  ReferenceServicesNav,
  ServicesBanner,
} from './ReferenceServices';
import '../services-reference.css';

export function ReferenceDirectory({ expert }: { expert: boolean }) {
  const [params, setParams] = useSearchParams();
  const [providers, setProviders] = useState<ProviderSearchResult>({ items: [], total: 0 });
  const [experts, setExperts] = useState<ExpertSearchResult>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0),
    [filtersOpen, setFiltersOpen] = useState(false);
  const key = params.toString();
  // The header's city, unless a shared link names one.
  const place = useSelectedPlace();
  const city = params.get('city') || placeLabel(place);
  const offset = Math.max(0, Math.min(9990, Number(params.get('offset') ?? 0) || 0));
  const size = 10,
    grid = expert && params.get('view') !== 'list';
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams(key);
    query.delete('view');
    if (!query.has('city')) query.set('city', city);
    const request = expert
      ? serviceCall(`/experts?${query}`, zExpertSearchResult).then((data) => {
          if (current) setExperts(data);
        })
      : searchProviders({
          city: query.get('city') || undefined,
          area: query.get('area') || undefined,
          category: query.get('category') || undefined,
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
  }, [key, expert, attempt, city]);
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
  // The local dev server has no providers, and its database may be missing
  // the services tables, so it shows examples instead of an empty or failed
  // page. A production build never does.
  // Filtered by the same city, service types and areas as a real search.
  const areas = splitParam(params.get('area')).map((area) => area.toLowerCase());
  const types = splitParam(params.get('category'));
  // A search the visitor narrowed can be widened; one with nothing to narrow
  // cannot, and saying "match these filters" there blames filters for an
  // empty directory.
  const isFiltered = types.length > 0 || areas.length > 0 || Boolean(params.get('q'));
  const usingExamples =
    showExampleProviders && !expert && !loading && (error !== '' || providers.total === 0);
  const examples = usingExamples
    ? exampleProviders.filter(
        ({ provider }) =>
          provider.city.toLowerCase() === city.toLowerCase() &&
          (!types.length || types.includes(provider.category)) &&
          (!areas.length || areas.some((area) => area.includes(provider.locality.toLowerCase()))),
      )
    : [];
  // Subscribed providers lead, keeping the chosen sort within each group.
  // ponytail: this orders one page; once the API knows who subscribed, the
  // search should rank them first so it holds across pages too.
  const providerEntries = (
    usingExamples
      ? examples
      : providers.items.map((provider) => ({ provider, contact: LOCKED_CONTACT }))
  )
    .slice()
    .sort((a, b) => Number(b.contact.state === 'public') - Number(a.contact.state === 'public'));
  const total = expert ? experts.total : usingExamples ? examples.length : providers.total;
  const count = expert ? experts.items.length : providerEntries.length;
  return (
    <div className="services-reference">
      <ServicesBanner expert={expert} />
      <div className="service-directory-content">
        <ReferenceServicesNav />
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
          <DirectoryFilters
            expert={expert}
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
          />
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
            {usingExamples ? (
              <p className="service-result-note" role="note">
                Example providers — local preview only.
                {error ? ` The live search failed (${error}).` : ''}
              </p>
            ) : null}
            {error && !usingExamples ? (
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
            ) : count === 0 && isFiltered ? (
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
            ) : count === 0 ? (
              <div className="service-result-state">
                <h2>
                  {expert
                    ? `No expert advisors listed in ${city} yet.`
                    : `No service providers listed in ${city} yet.`}
                </h2>
                <p>
                  {expert
                    ? 'Architects, engineers and consultants here can be the first. Listing is free.'
                    : 'Electricians, plumbers, contractors and other local businesses can be the first. Listing is free.'}
                </p>
                <div className="service-result-actions">
                  <Link className="service-button service-button-primary" to="/services/list-your-business">
                    List your business
                  </Link>
                  <Link className="service-button service-button-outline" to="/services/request">
                    Ask for a service
                  </Link>
                </div>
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
                  : providerEntries.map(({ provider, contact }) => (
                      <ReferenceProfessionalCard
                        key={provider.id}
                        provider={provider}
                        expert={false}
                        contact={contact}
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
