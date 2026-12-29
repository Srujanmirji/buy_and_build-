import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { BlockedPerson, BuyerRequirementPage } from '@buybuild/contracts/types';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { ApiError } from '../../../shared/api/problem';
import { browseRequirements, type BrowseFilters } from '../../../shared/api/requirements.api';
import { BlockedNotice } from '../../../shared/components/ReportOrBlock';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import '../post-property.css';
import '../requirements.css';
import { BrowseRequirementCard } from '../components/requirements/BrowseRequirementCard';
import { REQUIREMENT_TYPE_OPTIONS } from '../requirement-form';

export const meta: MetaFunction = () => [
  { title: 'Buyer requirements — Buy N Build' },
  { name: 'robots', content: 'noindex' },
];

const PAGE_SIZE = 20;
const INELIGIBLE = 'REQUIREMENTS_FOR_SELLERS';

type Loaded =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  | { state: 'ineligible' }
  | { state: 'ready'; page: BuyerRequirementPage };

function filtersFrom(params: URLSearchParams): { filters: BrowseFilters; pageNumber: number } {
  const intent = params.get('intent');
  const pageNumber = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  return {
    filters: {
      city: params.get('city')?.trim() || undefined,
      intent: intent === 'buy' || intent === 'rent' ? intent : undefined,
      propertyType: params.get('type') || undefined,
      limit: PAGE_SIZE,
      offset: (pageNumber - 1) * PAGE_SIZE,
    },
    pageNumber,
  };
}

/**
 * What buyers and tenants are looking for, for the people who can answer:
 * approved agents and builders, and owners with a live listing. Anyone else
 * is told how to become one, not shown an empty list.
 */
export function BrowseRequirementsPage() {
  const [params, setParams] = useSearchParams();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [notice, setNotice] = useState('');
  const [reloads, setReloads] = useState(0);
  const [blocked, setBlocked] = useState<BlockedPerson | null>(null);
  const { filters, pageNumber } = filtersFrom(params);
  const key = params.toString();

  const shownKey = useRef<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    // Reading the same page again keeps it on screen, or a reply being written to another post would be lost.
    const isRefresh = shownKey.current === key && loaded.state === 'ready';
    shownKey.current = key;
    if (!isRefresh) setLoaded({ state: 'loading' });
    browseRequirements(filtersFrom(params).filters).then(
      (page) => isCurrent && setLoaded({ state: 'ready', page }),
      (cause: unknown) => {
        if (!isCurrent) return;
        if (cause instanceof ApiError && cause.code === INELIGIBLE) setLoaded({ state: 'ineligible' });
        else {
          const message = cause instanceof Error ? cause.message : 'Could not load requirements.';
          if (isRefresh) setNotice(message);
          else setLoaded({ state: 'failed', message });
        }
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [params, reloads]);

  const apply = (form: FormData) => {
    const next = new URLSearchParams();
    for (const name of ['city', 'intent', 'type'] as const) {
      const value = String(form.get(name) ?? '').trim();
      if (value) next.set(name, value);
    }
    setNotice('');
    setBlocked(null);
    setParams(next);
  };
  const goToPage = (target: number) => {
    const next = new URLSearchParams(params);
    if (target <= 1) next.delete('page');
    else next.set('page', String(target));
    setNotice('');
    setBlocked(null);
    setParams(next);
  };

  return (
    <div className="property-container property-post">
      <div className="requirements-page">
        <header>
          <h1>Buyer requirements</h1>
          <p>
            Buyers and tenants describe the home they want. Respond with a message, and a listing of yours if one fits. You never see
            who they are; their number reaches you only if they chose to share it and you have responded.
          </p>
        </header>

        {loaded.state === 'ineligible' ? (
          <div className="requirements-empty" role="alert">
            <h2>Requirements are for agents, builders and owners with a live listing we have checked</h2>
            <p>
              To answer buyers, get an agent or builder application approved, or have a property listing live and checked by our
              team. If yours is live, this page opens once we have checked it.
            </p>
            <div className="requirements-actions">
              <Link to="/agent">Apply as an agent or builder</Link>
              <Link to="/properties/post">Post a property</Link>
            </div>
            <p className="property-post-hint">Looking for a home yourself?</p>
            <Link className="requirements-link" to="/properties/requirements/new">
              Post what you are looking for
            </Link>
          </div>
        ) : (
          <>
            <form
              key={key}
              className="requirements-filters"
              aria-label="Filter requirements"
              onSubmit={(event) => {
                event.preventDefault();
                apply(new FormData(event.currentTarget));
              }}
            >
              <div className="property-post-field">
                <label htmlFor="browse-city">City</label>
                <div className="property-post-input">
                  <input id="browse-city" name="city" defaultValue={filters.city ?? ''} maxLength={120} autoComplete="off" />
                </div>
              </div>
              <div className="property-post-field">
                <label htmlFor="browse-intent">Looking to</label>
                <select id="browse-intent" name="intent" defaultValue={filters.intent ?? ''}>
                  <option value="">Buy or rent</option>
                  <option value="buy">Buy</option>
                  <option value="rent">Rent</option>
                </select>
              </div>
              <div className="property-post-field">
                <label htmlFor="browse-type">Kind of property</label>
                <select id="browse-type" name="type" defaultValue={filters.propertyType ?? ''}>
                  <option value="">Any kind</option>
                  {REQUIREMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit">Show requirements</button>
            </form>

            {blocked ? (
              <BlockedNotice
                key={blocked.id}
                blocked={blocked}
                whom="the person who posted it"
                onUndone={() => setReloads((count) => count + 1)}
              />
            ) : null}
            {notice ? (
              <p className="property-post-error" role="alert">
                {notice}
              </p>
            ) : null}
            {loaded.state === 'loading' ? (
              // Shaped like the cards and tall enough to push the footer off screen, so nothing jumps when they arrive.
              <div role="status" aria-label="Loading requirements">
                <span className="sr-only">Loading requirements…</span>
                <Skeleton className="mb-5 w-32" />
                <ul className="requirements-list" aria-hidden="true">
                  {[0, 1, 2, 3].map((card) => (
                    <li key={card} className="requirements-item">
                      <Skeleton className="h-5 w-3/4" />
                      <Skeleton className="w-1/3" />
                      <Skeleton variant="rectangular" className="h-24" />
                      <Skeleton variant="rectangular" className="h-11 w-32" />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {loaded.state === 'failed' ? (
              <div role="alert">
                <p className="property-post-error">{loaded.message}</p>
                <div className="requirements-actions">
                  <button type="button" onClick={() => setReloads((count) => count + 1)}>
                    Try again
                  </button>
                </div>
              </div>
            ) : null}
            {loaded.state === 'ready' && loaded.page.items.length === 0 ? (
              <div className="requirements-empty" role="status">
                <p>No open requirements match. Try another city or clear the filters.</p>
                {pageNumber > 1 ? (
                  <div className="requirements-actions">
                    <button type="button" onClick={() => goToPage(pageNumber - 1)}>
                      Previous page
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {loaded.state === 'ready' && loaded.page.items.length > 0 ? (
              <>
                <p role="status" className="property-post-hint">
                  {loaded.page.total === 1 ? '1 requirement' : `${loaded.page.total} requirements`}
                </p>
                <ul className="requirements-list">
                  {loaded.page.items.map((item) => (
                    <BrowseRequirementCard
                      key={item.id}
                      requirement={item}
                      onResponded={(id, buyerPhone) =>
                        setLoaded((current) =>
                          current.state === 'ready'
                            ? {
                                state: 'ready',
                                page: {
                                  ...current.page,
                                  items: current.page.items.map((entry) =>
                                    entry.id === id ? { ...entry, hasResponded: true, buyerPhone } : entry,
                                  ),
                                },
                              }
                            : current,
                        )
                      }
                      onStale={(message) => {
                        setNotice(message);
                        setReloads((count) => count + 1);
                      }}
                      onBlocked={(person) => {
                        setBlocked(person);
                        setNotice('');
                        // Read again: their other posts may go too, and the total changes.
                        setReloads((count) => count + 1);
                      }}
                    />
                  ))}
                </ul>
                <nav aria-label="Pages" className="requirements-actions">
                  {pageNumber > 1 ? (
                    <button type="button" onClick={() => goToPage(pageNumber - 1)}>
                      Previous page
                    </button>
                  ) : null}
                  {pageNumber * PAGE_SIZE < loaded.page.total ? (
                    <button type="button" onClick={() => goToPage(pageNumber + 1)}>
                      Next page
                    </button>
                  ) : null}
                </nav>
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default BrowseRequirementsPage;
export { RouteErrorBoundary as ErrorBoundary };
