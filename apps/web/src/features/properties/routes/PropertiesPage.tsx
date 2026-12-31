import { shouldRevalidateOnPathOnly } from '../../../shared/lib/revalidate';
import { Link, useSearchParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import {
  useListingSearch,
  type ListingSearchLoaderData,
} from '../use-listing-search';
import { useUrlFilter } from '../../../shared/hooks/use-url-filter';
import { useSession } from '../../../shared/stores/session.store';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { LISTING_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { DEFAULT_PLACE, placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import {
  activeFilterCount,
  filterStateFromParams,
  listingQueryFromParams,
  tabFromParams,
} from '../../../shared/lib/property-filters';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { searchListings } from '../../../shared/api/listings-search.api';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyDiscovery } from '../components/PropertyDiscovery';
import { YourActivity } from '../components/YourActivity';
import { PropertyHeroCarousel } from '../components/PropertyHeroCarousel';
import { PropertyIcon } from '../components/PropertyIcon';
import { PropertySearchPanel } from '../components/PropertySearchPanel';
import { isPlainAddress, pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

const SKELETON_CARDS = 4;

/** The landing shows a row of four; the full list is on the results page. */
const RECOMMENDED_COUNT = 4;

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
export async function loader({ request }: LoaderFunctionArgs): Promise<ListingSearchLoaderData> {
  // The server does not know where the visitor said they are — that lives in
  // their browser — so it answers for the default place and the browser
  // re-runs the search once it knows better.
  const query = {
    ...listingQueryFromParams(
      new URL(request.url).searchParams,
      placeLabel(DEFAULT_PLACE),
      new Date(),
    ),
    limit: RECOMMENDED_COUNT,
  };

  return { queryKey: JSON.stringify(query), results: await loaded(searchListings(query, visitorHeaders(request))) };
}

export { shouldRevalidateOnPathOnly as shouldRevalidate };

export function headers() {
  return { 'Cache-Control': LISTING_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data, matches, location }) => {
  const total = data?.results.total ?? 0;

  return publicPageTags({
    title: 'Properties for sale and rent — Buy N Build',
    description: total
      ? `${total} propert${total === 1 ? 'y' : 'ies'} for sale and rent on Buy N Build. Filter by locality, budget, BHK and furnishing, and contact the owner.`
      : 'Properties for sale and rent on Buy N Build. Filter by locality, budget, BHK and furnishing, and contact the owner.',
    url: pageUrl(matches, '/properties'),
    isIndexed: isPlainAddress(location.search),
  });
};

/** The listings, in the order the server returned them, in all four states. */
function PropertyResults({ loaderData }: { loaderData?: ListingSearchLoaderData }) {
  const session = useSession();
  const place = useSelectedPlace();
  const [params] = useSearchParams();
  const [city] = useUrlFilter('city', placeLabel(place));
  const isRenting = tabFromParams(params) === 'rent';
  const isFiltered =
    activeFilterCount(filterStateFromParams(params)) > 0 ||
    SEARCH_KEYS.some((key) => params.get(key));

  const query = {
    ...listingQueryFromParams(params, placeLabel(place), new Date()),
    limit: RECOMMENDED_COUNT,
  };
  const { results, isLoading, loadError, retry } = useListingSearch(query, loaderData);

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
                : results.total === 0
                  ? ''
                  : `The newest of ${results.total} published ${
                      results.total === 1 ? 'listing' : 'listings'
                    }, straight from owners, agents and builders.`}
            </p>
          </div>
          {results.total > 0 && (
            <Link className="property-text-link" to={`/properties/search?${params}`}>
              View all {results.total} properties
              <PropertyIcon name="arrow" />
            </Link>
          )}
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
            <button type="button" className="property-outline-button" onClick={retry}>
              Try again
            </button>
          </div>
        )}

        {!isLoading && !loadError && results.items.length === 0 && (
          <div className="property-empty" role="status" data-testid="listings-empty">
            <PropertyIcon name="search" />
            <h3>No properties match this search yet.</h3>
            <p>{isFiltered ? 'Try another city, or remove a filter.' : 'Try another city, or post yours.'}</p>
            {!isFiltered && (
              <Link className="property-outline-button" to="/properties/post">
                Post a property
                <PropertyIcon name="arrow" />
              </Link>
            )}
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
            {results.items.map((listing) => (
              <PropertyCard key={listing.id} listing={listing} />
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
            <Link to="/properties/post">List your property</Link>
          </li>
        </ul>
      </aside>
    </section>
  );
}

export function PropertiesPage({ loaderData }: { loaderData?: ListingSearchLoaderData }) {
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
        <YourActivity />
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
