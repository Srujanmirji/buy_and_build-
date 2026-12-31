import { Link, useLoaderData } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { fetchBuilderPage } from '../../../shared/api/projects.api';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { ProjectCard } from '../components/ProjectCard';
import { PropertyIcon } from '../components/PropertyIcon';
import { ProjectEnquiryForm } from '../components/ProjectEnquiryForm';
import { ReportBuilder } from '../components/ReportPage';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export async function loader({ params, request }: LoaderFunctionArgs) {
  return loaded(fetchBuilderPage(params.slug ?? '', visitorHeaders(request)));
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data, matches }) =>
  data
    ? publicPageTags({
        title: `${data.builder.name}: projects — Buy N Build`,
        description: `Projects by ${data.builder.name} on Buy N Build.`,
        url: pageUrl(matches, `/properties/builders/${encodeURIComponent(data.builder.slug)}`),
      })
    : [{ title: 'Builder not found — Buy N Build' }];

/** A builder and their live projects, with an enquiry form about any of them. Numbers stay on each project's reveal. */
export function BuilderPage() {
  const { builder, projects } = useLoaderData<typeof loader>();
  const website = builder.website && /^https?:\/\//.test(builder.website) ? builder.website : null;

  return (
    <div className="property-container project-page">
      <nav className="property-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/properties/projects">Projects</Link> / <Link to="/properties/builders">Builders</Link> /{' '}
        <span aria-current="page">{builder.name}</span>
      </nav>
      <header className="property-page-intro">
        <h1>{builder.name}</h1>
        <p>
          {[builder.establishedYear ? `Building since ${builder.establishedYear}` : null, builder.description || null]
            .filter(Boolean)
            .join(' · ') || 'Builder on Buy N Build.'}
        </p>
        <p className="project-builder-meta">
          {builder.isVerified ? (
            <span className="project-verified">
              <PropertyIcon name="shield" /> Registration papers checked
            </span>
          ) : null}
          {website ? (
            <a href={website} target="_blank" rel="noopener noreferrer nofollow">
              Website
            </a>
          ) : null}
          {/* On a phone the form follows every project, so the header points to it. */}
          {projects.length > 0 ? <a href="#enquiry">Send an enquiry</a> : null}
        </p>
        <ReportBuilder slug={builder.slug} />
      </header>

      {projects.length === 0 ? (
        <div className="property-empty" role="status">
          <PropertyIcon name="building" />
          <h2>No live projects from this builder right now.</h2>
          <Link className="property-primary-button" to="/properties/projects">
            See all projects
          </Link>
        </div>
      ) : (
        <div className="builder-page-layout">
          <ul className="project-grid">
            {projects.map((project, index) => (
              <li key={project.projectCode}>
                <ProjectCard project={project} isFirstScreen={index < 3} />
              </li>
            ))}
          </ul>
          <aside aria-label={`Contact ${builder.name}`}>
            <ProjectEnquiryForm builderName={builder.name} projects={projects} />
          </aside>
        </div>
      )}
    </div>
  );
}

export default BuilderPage;

export { RouteErrorBoundary as ErrorBoundary };
