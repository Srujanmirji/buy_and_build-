import { shouldRevalidateOnPathOnly } from '../../../shared/lib/revalidate';
import { publicUrl } from '../../../shared/lib/public-url';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { storedSearchAddress } from '@buybuild/utils/search-address';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { LISTING_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { DEFAULT_PLACE, placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { searchListings } from '../../../shared/api/listings-search.api';
import type { SavedSearch as AccountSavedSearch } from '@buybuild/contracts/types';
import { deleteSavedSearch, fetchSavedSearches, saveSearch } from '../../../shared/api/saved-searches.api';
import { useSession } from '../../../shared/stores/session.store';
import {
  activeFilterCount,
  filterStateFromParams,
  listingQueryFromParams,
  tabFromParams,
  typeChoices,
} from '../../../shared/lib/property-filters';
import {
  SAVED_SEARCHES,
  type SavedSearch,
  readList,
  useBrowserList,
  withFirst,
  writeList,
} from '../../../shared/lib/browser-lists';
import {
  useListingSearch,
  type ListingSearchLoaderData,
} from '../use-listing-search';
import { HOME_TYPES } from '../property-search';
import { AdSlot } from '../components/AdSlot';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyListCard } from '../components/PropertyListCard';
import { PropertyIcon } from '../components/PropertyIcon';
import { PropertySearchPanel } from '../components/PropertySearchPanel';
import { SearchFilters } from '../components/SearchFilters';
import { SearchPagination } from '../components/SearchPagination';
import { publicPageTags } from '../../../shared/lib/page-meta';

export const PAGE_SIZE = 24;
/** The inline ad follows this many results, or the last one on a shorter page. */
const INLINE_AD_AFTER = 6;
/** Photos of this many results load at once; the rest wait until scrolled to. */
const FIRST_SCREEN_CARDS = 3;

const TAB_NOUN = {
  buy: 'Properties for sale',
  rent: 'Properties to rent',
  pg: 'PGs and co-living',
  commercial: 'Commercial property',
  plots: 'Plots and land',
} as const;

/** Page 1 unless the URL holds a sensible whole number. */
export function pageFromParams(params: URLSearchParams): number {
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

function queryFor(params: URLSearchParams, city: string) {
  return {
    ...listingQueryFromParams(params, city, new Date()),
    limit: PAGE_SIZE,
    offset: (pageFromParams(params) - 1) * PAGE_SIZE,
  };
}

/** Rendered on the server so the first page of results is in the HTML. */
export async function loader({ request }: LoaderFunctionArgs): Promise<ListingSearchLoaderData & { origin: string }> {
  const query = queryFor(new URL(request.url).searchParams, placeLabel(DEFAULT_PLACE));
  return {
    queryKey: JSON.stringify(query),
    results: await loaded(searchListings(query, visitorHeaders(request))),
    origin: publicUrl(request).origin,
  };
}

export { shouldRevalidateOnPathOnly as shouldRevalidate };

export function headers() {
  return { 'Cache-Control': LISTING_PAGE_CACHE };
}

/**
 * What a search engine may do with a search. A city and a tab is a page worth
 * ranking, at one address; any filter, order or later page of it is a
 * near-duplicate, and one with no results is nothing at all.
 */
function indexing(params: URLSearchParams, city: string, data?: { origin: string; results: { total: number } }) {
  const isFiltered = [...params.keys()].some((key) => key !== 'city' && key !== 'tab');
  const tab = tabFromParams(params);
  const canonical = new URLSearchParams({ city, ...(tab === 'buy' ? {} : { tab }) });
  return {
    isIndexed: !isFiltered && data?.results.total !== 0,
    url: data && `${data.origin}/properties/search?${canonical}`,
  };
}

export const meta: MetaFunction<typeof loader> = ({ data, location }) => {
  const params = new URLSearchParams(location.search);
  const city = params.get('city') || placeLabel(DEFAULT_PLACE);
  const noun = TAB_NOUN[tabFromParams(params)];
  return publicPageTags({
    title: `${noun} in ${city} — Buy N Build`,
    description: `${noun} in ${city}, posted by owners, agents and builders. Filter by budget, BHK, furnishing and possession, and contact the poster.`,
    ...indexing(params, city, data),
  });
};

export function PropertySearchPage({ loaderData }: { loaderData?: ListingSearchLoaderData }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const place = useSelectedPlace();
  const [city] = useUrlFilter('city', placeLabel(place));
  const [sortBy, setSortBy] = useUrlFilter('sort', 'Relevance');
  const [view, setView] = useUrlFilter('view', 'list', ['list', 'grid'] as const);
  const homeType = params.get('type') ?? '';
  const tab = tabFromParams(params);
  const page = pageFromParams(params);
  const filterCount = activeFilterCount(filterStateFromParams(params));
  // The city, tab, order and layout narrow nothing, so there is nothing to clear in them.
  const canClear = [...params.keys()].some((key) => !['city', 'tab', 'sort', 'view'].includes(key));
  const drawer = useRef<HTMLDialogElement>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const { results, isLoading, loadError, retry } = useListingSearch(
    queryFor(params, placeLabel(place)),
    loaderData,
  );
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = first + results.items.length - 1;
  const heading = `${TAB_NOUN[tab]} in ${city}`;
  const typeOptions = tab === 'buy' || tab === 'rent' ? HOME_TYPES : typeChoices(tab);

  const savedSearches = useBrowserList<SavedSearch>(SAVED_SEARCHES.key);
  const here = `${location.pathname}${location.search}`;
  // Signed in, searches live on the account and alert about new matches;
  // signed out, they stay in this browser as before.
  const session = useSession();
  const [accountSaved, setAccountSaved] = useState<AccountSavedSearch[] | null>(null);
  const [saveNote, setSaveNote] = useState<{ text: string; isError?: boolean } | null>(null);
  /** Counts newer knowledge of the list, so a slower read cannot replace it. */
  const listVersion = useRef(0);
  useEffect(() => {
    const version = ++listVersion.current;
    setAccountSaved(null);
    if (!session) return;
    fetchSavedSearches()
      .then((list) => {
        if (listVersion.current === version) setAccountSaved(list);
      })
      .catch(() => {
        if (listVersion.current === version) setAccountSaved(null);
      });
  }, [session]);
  // The note is about one search, so it goes when the search changes.
  const shownSearch = useRef(here);
  useEffect(() => {
    shownSearch.current = here;
    setSaveNote(null);
  }, [here]);
  const isHere = (saved: AccountSavedSearch) => storedSearchAddress(saved.url) === storedSearchAddress(here);
  // Signed in, only the account counts: the alerts never read the browser's list.
  const isSaved = session
    ? Boolean(accountSaved?.some(isHere))
    : savedSearches.some((saved) => saved.url === here);

  function keepList(list: AccountSavedSearch[]) {
    listVersion.current += 1;
    setAccountSaved(list);
  }

  async function toggleAccountSaved() {
    setSaveNote(null);
    // A save that ends after the search changed says nothing about the new one.
    const note = (next: { text: string; isError?: boolean }) => {
      if (shownSearch.current === here) setSaveNote(next);
    };
    try {
      // The first read may have failed or still be on its way, so ask again.
      const list = accountSaved ?? (await fetchSavedSearches());
      keepList(list);
      const match = list.find(isHere);
      if (match) {
        // Removed only if the button said it was saved when it was pressed.
        if (!isSaved) return;
        await deleteSavedSearch(match.id);
        keepList(list.filter((saved) => saved.id !== match.id));
        return;
      }
      // What this page searches for, without paging or order: what the alert job runs.
      const query = Object.fromEntries(
        Object.entries(queryFor(params, city)).filter(([key]) => !['limit', 'offset', 'sort'].includes(key)),
      );
      const saved = await saveSearch({ label: heading, url: here, query });
      keepList([saved, ...list.filter((item) => item.id !== saved.id)]);
      note({ text: 'Saved. We will tell you when new homes match, at most once a day.' });
    } catch (cause: unknown) {
      note({ text: cause instanceof Error ? cause.message : 'Could not save this search.', isError: true });
    }
  }

  function toggleSaved() {
    if (session) {
      void toggleAccountSaved();
      return;
    }
    setSaveNote(isSaved ? null : { text: 'Saved in this browser. Sign in to be told about new matches.' });
    const current = readList<SavedSearch>(SAVED_SEARCHES.key);
    writeList(
      SAVED_SEARCHES.key,
      isSaved
        ? current.filter((saved) => saved.url !== here)
        : withFirst(
            current,
            { url: here, label: heading },
            SAVED_SEARCHES.max,
            (a, b) => a.url === b.url,
          ),
    );
  }

  function openDrawer() {
    setIsDrawerOpen(true);
    drawer.current?.showModal();
  }

  return (
    <div className="property-search-page">
      <nav className="property-container property-breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link to="/">Home</Link>
          </li>
          <li>
            <Link to={`/properties?${new URLSearchParams({ city })}`}>Properties</Link>
          </li>
          <li aria-current="page">{heading}</li>
        </ol>
      </nav>

      <div className="property-search-sticky">
        <PropertySearchPanel city={city} showQuickFilters={false} />
      </div>

      <div className="property-container property-search-layout">
        <aside className="property-search-sidebar" aria-label="Filters">
          <SearchFilters />
          <AdSlot placement="property_search_sidebar" city={city} variant="card" />
        </aside>

        <section className="property-search-results" aria-labelledby="property-search-title">
          <div className="property-search-intro">
            <h1 id="property-search-title">{heading}</h1>
            <p>
              {TAB_NOUN[tab]} in {city} posted by owners, agents and builders. Every listing below
              is live; contact details open on the listing page.
            </p>
          </div>
          <div className="property-search-toolbar">
            <p aria-live="polite" className="property-search-count">
              {isLoading
                ? 'Loading listings…'
                : results.total === 0
                  ? 'No published listings match'
                  : results.total <= PAGE_SIZE
                    ? `Showing ${results.total} ${results.total === 1 ? 'listing' : 'listings'}`
                    : `Showing ${first}–${last} of ${results.total} listings`}
            </p>
            <div className="property-search-actions">
              <button
                type="button"
                className="property-outline-button property-drawer-button"
                onClick={openDrawer}
              >
                <PropertyIcon name="filter" />
                Filters{filterCount > 0 ? ` (${filterCount})` : ''}
              </button>
              <button
                type="button"
                className="property-outline-button"
                aria-pressed={isSaved}
                onClick={toggleSaved}
              >
                <PropertyIcon name="heart" />
                <span className="property-wide-label">
                  {isSaved ? 'Search saved' : 'Save search'}
                </span>
              </button>
              <label className="property-sort">
                <span className="property-wide-label">Sort by</span>
                <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                  {/* The API orders by newest or by price; there is no relevance score to sell. */}
                  <option value="Relevance">Newest first</option>
                  <option value="PriceLowHigh">Price: low to high</option>
                  <option value="PriceHighLow">Price: high to low</option>
                  {tab !== 'pg' && <option value="AreaLowHigh">Area: small to large</option>}
                  {tab !== 'pg' && <option value="AreaHighLow">Area: large to small</option>}
                </select>
              </label>
              <div className="property-view-toggle" role="group" aria-label="Layout">
                <button
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                >
                  <PropertyIcon name="menu" />
                  <span className="property-wide-label">List</span>
                </button>
                <button
                  type="button"
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                >
                  <PropertyIcon name="building" />
                  <span className="property-wide-label">Grid</span>
                </button>
              </div>
            </div>
          </div>

          {/* The status region stays on the page, so its text is announced when it arrives. */}
          <p role="status" className={saveNote && !saveNote.isError ? 'property-save-note' : 'sr-only'}>
            {saveNote?.isError ? '' : saveNote?.text}
          </p>
          {saveNote?.isError && (
            <p role="alert" className="property-error">
              {saveNote.text}
            </p>
          )}

          {typeOptions.length > 0 && (
            <div className="property-type-chips" role="group" aria-label="Property type">
              {[{ value: '', label: 'All' }, ...typeOptions].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={homeType === option.value}
                  onClick={() =>
                    // A new type is a new result set: back to page one, like the sidebar.
                    setParams(
                      (current) => {
                        const next = new URLSearchParams(current);
                        next.delete('page');
                        if (option.value) next.set('type', option.value);
                        else next.delete('type');
                        return next;
                      },
                      { replace: true, preventScrollReset: true },
                    )
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}

          {isLoading && (
            <div
              className="property-card-grid"
              data-view={view}
              role="status"
              aria-label="Loading listings"
            >
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="property-card-skeleton" />
              ))}
            </div>
          )}

          {!isLoading && loadError && (
            <div className="property-error" role="alert" data-testid="listings-error">
              <p>{loadError}</p>
              <button type="button" className="property-outline-button" onClick={retry}>
                Try again
              </button>
            </div>
          )}

          {!isLoading && !loadError && results.items.length === 0 && (
            <div className="property-empty" role="status" data-testid="listings-empty">
              <PropertyIcon name="search" />
              <h2>No properties match this search yet.</h2>
              <p>
                {canClear
                  ? 'Try another city, a wider budget, or fewer filters.'
                  : 'Try another city, or tell us what you are looking for.'}
              </p>
              <Link
                className="property-outline-button"
                to={
                  canClear
                    ? `/properties/search?${new URLSearchParams({ city })}`
                    : '/properties/requirements/new'
                }
              >
                {canClear ? 'Clear filters' : 'Post a requirement'}
                <PropertyIcon name="arrow" />
              </Link>
            </div>
          )}

          {!isLoading && !loadError && results.items.length > 0 && (
            <>
              {/* The cards are <h3>, as on every page that shows them, so they need an <h2> above. */}
              <h2 className="sr-only">Search results</h2>
              <div className="property-card-grid" data-view={view}>
                {results.items.map((listing, index) => (
                  <Fragment key={listing.id}>
                    {view === 'list' ? (
                      <PropertyListCard listing={listing} isFirstScreen={index < FIRST_SCREEN_CARDS} />
                    ) : (
                      <PropertyCard listing={listing} isFirstScreen={index < FIRST_SCREEN_CARDS} />
                    )}
                    {index === Math.min(INLINE_AD_AFTER, results.items.length) - 1 && (
                      <AdSlot placement="property_search_inline" city={city} variant="banner" />
                    )}
                  </Fragment>
                ))}
              </div>
              <SearchPagination page={page} total={results.total} pageSize={PAGE_SIZE} />
            </>
          )}
        </section>
      </div>

      <dialog
        ref={drawer}
        className="property-filter-drawer"
        aria-label="Filters"
        onClose={() => setIsDrawerOpen(false)}
      >
        {isDrawerOpen && <SearchFilters />}
        <div className="property-filter-drawer-foot">
          <button
            type="button"
            className="property-primary-button"
            onClick={() => drawer.current?.close()}
          >
            {isLoading
              ? 'Show results'
              : `Show ${results.total} ${results.total === 1 ? 'result' : 'results'}`}
          </button>
        </div>
      </dialog>
    </div>
  );
}

export default PropertySearchPage;

export { RouteErrorBoundary as ErrorBoundary };
