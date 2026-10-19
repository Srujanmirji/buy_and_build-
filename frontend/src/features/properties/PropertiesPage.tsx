import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import type { ListingSearchResult } from '@buybuild/contracts/types';
import { useUrlFilter } from '../../lib/useUrlFilter';
import { useSession } from '../../lib/sessionStore';
import { RouteErrorBoundary } from '../../app/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../lib/publicPageCache';
import { DEFAULT_PLACE, placeLabel, useSelectedPlace } from '../../lib/locationStore';
import {
  activeFilterCount,
  filterStateFromParams,
  listingQueryFromParams,
  tabFromParams,
} from './propertyFilters';
import { searchListings } from './listings.search';
import { PropertyCard } from './components/PropertyCard';
import { PropertyDiscovery } from './components/PropertyDiscovery';
import { PropertyHeroCarousel } from './components/PropertyHeroCarousel';
import { PropertyIcon } from './components/PropertyIcon';
import { PropertySearchPanel } from './components/PropertySearchPanel';
import { SponsoredPropertyListing } from './components/SponsoredPropertyListing';
import { PROPERTY_SPONSORED_LISTINGS } from './ads/propertyAdFixtures';

interface PropertiesLoaderData {
  /** The query these results answer, so the browser knows not to repeat it. */
  queryKey: string;
  results: ListingSearchResult;
}

const SKELETON_CARDS = 4;

/** Keys that narrow the results; any of them on means "matching your search". */
const SEARCH_KEYS = ['q', 'budget', 'type'];

/**
 * The search, run on the server, so a crawler reads listings rather than an
 * empty shell. The browser takes over from here: changing a filter writes the
 * URL, and the search runs again.
 *
 * A failure is thrown rather than rendered. An outage should answer 500, not
 * serve a cacheable page that says there are no properties.
 */
export async function loader({ request }: LoaderFunctionArgs): Promise<PropertiesLoaderData> {
  // The server does not know where the visitor said they are — that lives in
  // their browser — so it answers for the default place and the browser
  // re-runs the search once it knows better.
  const query = listingQueryFromParams(
    new URL(request.url).searchParams,
    placeLabel(DEFAULT_PLACE),
    new Date(),
  );

  return { queryKey: JSON.stringify(query), results: await searchListings(query) };
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data }) => {
  const total = data?.results.total ?? 0;

  return [
    { title: 'Properties for sale and rent — Buy N Build' },
    {
      name: 'description',
      content: total
        ? `${total} propert${total === 1 ? 'y' : 'ies'} for sale and rent on Buy N Build. Filter by locality, budget, BHK and furnishing, and contact the owner.`
        : 'Properties for sale and rent on Buy N Build. Filter by locality, budget, BHK and furnishing, and contact the owner.',
    },
  ];
};

/** The listings, in the order the server returned them, in all four states. */
function PropertyResults({ loaderData }: { loaderData?: PropertiesLoaderData }) {
  const session = useSession();
  const place = useSelectedPlace();
  const [params] = useSearchParams();
  const [city] = useUrlFilter('city', placeLabel(place));
  const [sortBy, setSortBy] = useUrlFilter('sort', 'Relevance');
  const isRenting = tabFromParams(params) === 'rent';
  const isFiltered =
    activeFilterCount(filterStateFromParams(params)) > 0 ||
    SEARCH_KEYS.some((key) => params.get(key));

  const [results, setResults] = useState<ListingSearchResult>(
    loaderData?.results ?? { items: [], total: 0 },
  );
  const [isLoading, setIsLoading] = useState(!loaderData);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  /**
   * The same derivation the loader used, from the same URL. Only the chosen
   * place is not in it, and that is the one thing the server cannot know.
   */
  const queryKey = JSON.stringify(listingQueryFromParams(params, placeLabel(place), new Date()));

  /** The server already ran this exact search, so the first render does not repeat it. */
  const servedQueryKey = useRef(loaderData?.queryKey);

  useEffect(() => {
    if (servedQueryKey.current === queryKey) {
      servedQueryKey.current = undefined;
      return;
    }

    let isCurrent = true;
    setIsLoading(true);

    searchListings(JSON.parse(queryKey) as ReturnType<typeof listingQueryFromParams>)
      .then((found) => {
        // Filters change faster than requests return; without this an earlier
        // search can land after a later one and show the wrong list.
        if (!isCurrent) return;
        setResults(found);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load listings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [queryKey, attempt]);

  const sponsoredListing = PROPERTY_SPONSORED_LISTINGS.find((campaign) => campaign.active);

  return (
    <section
      className="property-section property-recommendations"
      id="recommendations"
      aria-labelledby="property-results-title"
    >
      <div className="property-results">
        <div className="property-section-heading">
          <div>
            <h2 id="property-results-title">
              {isFiltered
                ? 'Properties matching your search'
                : `Properties ${isRenting ? 'to rent' : 'for sale'} in ${city}`}
            </h2>
            <p aria-live="polite">
              {isLoading
                ? 'Loading listings…'
                : `Showing ${results.items.length} of ${results.total} published ${
                    results.total === 1 ? 'listing' : 'listings'
                  }`}
            </p>
          </div>
          <label className="property-sort">
            Sort
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="Relevance">Newest</option>
              <option value="PriceLowHigh">Price: low to high</option>
              <option value="PriceHighLow">Price: high to low</option>
            </select>
          </label>
        </div>

        {isLoading && (
          <div className="property-card-grid" role="status" aria-label="Loading listings">
            {Array.from({ length: SKELETON_CARDS }, (_, index) => (
              <div key={index} className="property-card-skeleton" />
            ))}
          </div>
        )}

        {!isLoading && loadError && (
          <div className="property-error" role="alert" data-testid="listings-error">
            <p>{loadError}</p>
            <button
              type="button"
              className="property-outline-button"
              onClick={() => setAttempt((count) => count + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !loadError && results.items.length === 0 && (
          <div className="property-empty" role="status" data-testid="listings-empty">
            <PropertyIcon name="search" />
            <h3>No properties match this search yet.</h3>
            <p>Try another city, or remove a filter.</p>
            {isFiltered && (
              <Link
                className="property-outline-button"
                to={`/properties?city=${encodeURIComponent(city)}`}
              >
                Clear filters
                <PropertyIcon name="arrow" />
              </Link>
            )}
          </div>
        )}

        {!isLoading && !loadError && results.items.length > 0 && (
          <div className="property-card-grid">
            {results.items.map((listing, index) => (
              <Fragment key={listing.id}>
                <PropertyCard listing={listing} />
                {/* After the first organic result, never before it. */}
                {index === 0 && sponsoredListing && (
                  <SponsoredPropertyListing campaign={sponsoredListing} />
                )}
              </Fragment>
            ))}
          </div>
        )}
      </div>
      <aside className="property-account-panel" aria-label="Property account">
        <div className="property-account-heading">
          <span className="property-avatar">
            <PropertyIcon name="user" />
          </span>
          <h2>{session ? `Welcome, ${session.user.name}` : 'Welcome, guest'}</h2>
        </div>
        <p>
          {session
            ? 'Manage your listings and account.'
            : 'Sign in to contact owners and manage your listings.'}
        </p>
        <Link className="property-primary-button" to={session ? '/account' : '/auth'}>
          {session ? 'Go to my account' : 'Login / Register'}
        </Link>
        <ul>
          <li>
            <PropertyIcon name="shield" />
            Contact details stay private
          </li>
          <li>
            <PropertyIcon name="search" />
            Refine and share your search
          </li>
          <li>
            <PropertyIcon name="pin" />
            <Link to="/properties/in">Browse by city and locality</Link>
          </li>
          <li>
            <PropertyIcon name="home" />
            <Link to="/seller">List your property</Link>
          </li>
        </ul>
      </aside>
    </section>
  );
}

export function PropertiesPage({ loaderData }: { loaderData?: PropertiesLoaderData }) {
  const place = useSelectedPlace();
  // The city defaults to wherever the visitor has said they are. It stays in
  // the URL so a filtered page is shareable; the default is not written there.
  const [city] = useUrlFilter('city', placeLabel(place));

  return (
    <div data-testid="properties-page">
      <PropertyHeroCarousel city={city} />
      <div id="property-search">
        <PropertySearchPanel city={city} />
      </div>
      <div className="property-container property-discovery">
        <PropertyResults loaderData={loaderData} />
        <PropertyDiscovery city={city} />
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PropertiesPage;

/**
 * A failure here renders inside the layout, not instead of it: the header and
 * footer stay, so a visitor who hits an outage can go somewhere else.
 */
export { RouteErrorBoundary as ErrorBoundary };
