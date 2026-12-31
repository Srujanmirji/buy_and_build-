import { Form, Link, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { searchProjects } from '../../../shared/api/projects.api';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { ProjectCard } from '../components/ProjectCard';
import { PropertyIcon } from '../components/PropertyIcon';
import { CONSTRUCTION_FILTERS } from '../project-display';
import { isPlainAddress, pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

const PAGE_SIZE = 24;
const BHK_FILTERS = [
  { value: '0', label: '1 RK' },
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4', label: '4+ BHK' },
];

function filtersFrom(params: URLSearchParams) {
  const page = Number(params.get('page'));
  return {
    q: params.get('q')?.trim() || undefined,
    city: params.get('city')?.trim() || undefined,
    construction: params.get('construction') || undefined,
    bedrooms: params.get('bedrooms') || undefined,
    builder: params.get('builder') || undefined,
    limit: PAGE_SIZE,
    offset: Number.isInteger(page) && page > 1 ? (page - 1) * PAGE_SIZE : 0,
  };
}

/** The search runs on the server, so the first page of projects is in the HTML. */
export async function loader({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams;
  return loaded(searchProjects(filtersFrom(params), visitorHeaders(request)));
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data, matches, location }) =>
  publicPageTags({
    title: 'New projects and builders — Buy N Build',
    description:
      'New launches, under-construction and ready-to-move projects from builders on Buy N Build, with unit types, prices and RERA details.',
    url: pageUrl(matches, '/properties/projects'),
    // An empty or filtered list should not rank in place of real project pages.
    isIndexed: data !== undefined && data.total > 0 && isPlainAddress(location.search),
  });

/**
 * New-build projects. Filters live in the URL, so a search can be shared and
 * crawled; changing one reloads the list from the server.
 */
export function ProjectsPage() {
  const { items, total } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const isLoading = navigation.state === 'loading' && navigation.location.pathname === '/properties/projects';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pages = Math.ceil(total / PAGE_SIZE);
  const hasFilters = ['q', 'city', 'construction', 'bedrooms', 'builder'].some((key) => params.get(key));

  const pageHref = (to: number) => {
    const next = new URLSearchParams(params);
    if (to <= 1) next.delete('page');
    else next.set('page', String(to));
    const query = next.toString();
    return query ? `?${query}` : '';
  };

  return (
    <div className="property-container project-page">
      <header className="property-page-intro">
        <h1>New projects and builders</h1>
        <p>
          New launches and homes being built, with each project’s unit types, prices and RERA details.{' '}
          <Link to="/properties/builders">Browse builders</Link>
        </p>
      </header>

      <Form method="get" className="project-filters" aria-label="Filter projects">
        <label>
          <span>Search</span>
          <input name="q" type="search" defaultValue={params.get('q') ?? ''} placeholder="Project, locality or builder" />
        </label>
        <label>
          <span>City</span>
          <input name="city" defaultValue={params.get('city') ?? ''} placeholder="Any city" autoComplete="address-level2" />
        </label>
        <label>
          <span>Stage</span>
          <select name="construction" defaultValue={params.get('construction') ?? ''}>
            <option value="">Any stage</option>
            {CONSTRUCTION_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Bedrooms</span>
          <select name="bedrooms" defaultValue={params.get('bedrooms') ?? ''}>
            <option value="">Any</option>
            {BHK_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="property-primary-button">
          <PropertyIcon name="search" />
          Search
        </button>
      </Form>

      <p className="project-count" role="status" aria-live="polite">
        {isLoading ? 'Searching…' : total === 1 ? '1 project' : `${total} projects`}
      </p>

      {isLoading ? (
        <ul className="project-grid" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="project-card project-card-skeleton" />
          ))}
        </ul>
      ) : items.length === 0 ? (
        <div className="property-empty" role="status">
          <PropertyIcon name="building" />
          <h2>{hasFilters ? 'No projects match this search.' : 'No projects listed yet.'}</h2>
          <p>
            {hasFilters
              ? 'Try another city or stage, or clear the filters.'
              : 'Builders post projects after our team approves them. Homes still being built are also listed one by one.'}
          </p>
          <div className="property-empty-actions">
            {hasFilters ? (
              <Link className="property-primary-button" to="/properties/projects">
                Clear filters
              </Link>
            ) : (
              <Link className="property-primary-button" to="/properties/search?possession=under_construction">
                Under-construction homes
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
          <ul className="project-grid">
            {items.map((project, index) => (
              <li key={project.projectCode}>
                <ProjectCard project={project} isFirstScreen={index < 3} />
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

export default ProjectsPage;

export { RouteErrorBoundary as ErrorBoundary };
