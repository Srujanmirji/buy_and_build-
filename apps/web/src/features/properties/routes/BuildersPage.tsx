import { Form, Link, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { listBuilders } from '../../../shared/api/projects.api';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { BuilderCard } from '../components/BuilderCard';
import { PropertyIcon } from '../components/PropertyIcon';
import { isPlainAddress, pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

const PAGE_SIZE = 24;
const FILTER_KEYS = ['q', 'city', 'verified'] as const;

export function builderFiltersFrom(params: URLSearchParams) {
  const page = Number(params.get('page'));
  return {
    q: params.get('q')?.trim() || undefined,
    city: params.get('city')?.trim() || undefined,
    verified: params.get('verified') === 'true' ? ('true' as const) : undefined,
    limit: PAGE_SIZE,
    offset: Number.isInteger(page) && page > 1 ? (page - 1) * PAGE_SIZE : 0,
  };
}

/** The directory is read on the server, so the first page of builders is in the HTML. */
export async function loader({ request }: LoaderFunctionArgs) {
  return loaded(
    listBuilders(builderFiltersFrom(new URL(request.url).searchParams), visitorHeaders(request)),
  );
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data, matches, location }) =>
  publicPageTags({
    title: 'Builders and developers — Buy N Build',
    description:
      'Builders with live projects on Buy N Build: who they are, where they build, and whose registration papers our team has checked.',
    url: pageUrl(matches, '/properties/builders'),
    // Only the plain, non-empty directory should rank; filtered and empty pages point back to it.
    isIndexed: data !== undefined && data.total > 0 && isPlainAddress(location.search),
  });

/**
 * Every builder with a live project. Filters live in the URL, so a search can be
 * shared and crawled; changing one reloads the list from the server.
 */
export function BuildersPage() {
  const { items, total } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const isLoading = navigation.state === 'loading' && navigation.location.pathname === '/properties/builders';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pages = Math.ceil(total / PAGE_SIZE);
  const hasFilters = FILTER_KEYS.some((key) => params.get(key));

  const pageHref = (to: number) => {
    const next = new URLSearchParams(params);
    if (to <= 1) next.delete('page');
    else next.set('page', String(to));
    const query = next.toString();
    return query ? `?${query}` : '';
  };

  return (
    <div className="property-container project-page">
      <nav className="property-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/properties/projects">Projects</Link> / <span aria-current="page">Builders</span>
      </nav>
      <header className="property-page-intro">
        <h1>Builders</h1>
        <p>Every builder with a live project here. “Registration papers checked” means our team has seen their registration documents.</p>
      </header>

      <Form method="get" className="project-filters builder-filters" aria-label="Filter builders">
        <label>
          <span>Builder name</span>
          <input name="q" type="search" defaultValue={params.get('q') ?? ''} placeholder="Any builder" />
        </label>
        <label>
          <span>City</span>
          <input name="city" defaultValue={params.get('city') ?? ''} placeholder="Any city" autoComplete="address-level2" />
        </label>
        <label className="builder-filter-check">
          <input name="verified" type="checkbox" value="true" defaultChecked={params.get('verified') === 'true'} />
          <span>Registration papers checked</span>
        </label>
        <button type="submit" className="property-primary-button">
          <PropertyIcon name="search" />
          Search
        </button>
      </Form>

      <p className="project-count" role="status" aria-live="polite">
        {isLoading ? 'Searching…' : total === 1 ? '1 builder' : `${total} builders`}
      </p>

      {isLoading ? (
        <ul className="builder-grid" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="builder-card builder-card-skeleton" />
          ))}
        </ul>
      ) : items.length === 0 ? (
        <div className="property-empty" role="status">
          <PropertyIcon name="building" />
          <h2>{hasFilters ? 'No builders match this search.' : 'No builders listed yet.'}</h2>
          <p>
            {hasFilters
              ? 'Try another name or city, or clear the filters.'
              : 'A builder appears here once our team approves their first project.'}
          </p>
          <div className="property-empty-actions">
            {hasFilters ? (
              <Link className="property-primary-button" to="/properties/builders">
                Clear filters
              </Link>
            ) : (
              <Link className="property-primary-button" to="/properties/projects">
                See all projects
              </Link>
            )}
            <Link className="property-outline-button" to="/agent">
              Builder? List with us
              <PropertyIcon name="arrow" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <ul className="builder-grid">
            {items.map((builder) => (
              <li key={builder.id}>
                <BuilderCard builder={builder} />
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <nav className="project-pager" aria-label="Pages">
              {page > 1 ? (
                <Link className="property-outline-button" to={pageHref(page - 1)}>
                  Previous
                </Link>
              ) : null}
              <span>
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link className="property-outline-button" to={pageHref(page + 1)}>
                  Next
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}

export default BuildersPage;

export { RouteErrorBoundary as ErrorBoundary };
