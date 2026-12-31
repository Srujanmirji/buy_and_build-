import { Link, useLoaderData } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { formatArea, formatPropertyPrice } from '@buybuild/utils/formatters';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { fetchPublicProject } from '../../../shared/api/projects.api';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { ListingAreaMap } from '../components/ListingAreaMap';
import { ListingGallery } from '../components/ListingGallery';
import { PropertyIcon } from '../components/PropertyIcon';
import { ProjectEnquiryForm } from '../components/ProjectEnquiryForm';
import { ReportProject } from '../components/ReportPage';
import { propertyTypeLabel } from '../listing-facts';
import { bhkSummary, constructionLabel, possessionLabel, priceRange } from '../project-display';
import { photoAt } from '../../../shared/lib/photo-size';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export async function loader({ params, request }: LoaderFunctionArgs) {
  return loaded(fetchPublicProject(params.projectCode ?? '', visitorHeaders(request)));
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data, matches }) =>
  data
    ? publicPageTags({
        title: `${data.name} by ${data.builder.name}, ${data.localityPublic} — Buy N Build`,
        description: `${constructionLabel(data.constructionStatus)} project in ${data.localityPublic}, ${data.city}. ${priceRange(data.pricePaiseFrom, data.pricePaiseTo)}.`,
        url: pageUrl(matches, `/properties/projects/${encodeURIComponent(data.projectCode)}`),
        image: data.coverImageUrl,
      })
    : [{ title: 'Project not found — Buy N Build' }];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (date: string | null | undefined) => {
  const match = date ? /^(\d{4})-(\d{2})/.exec(date) : null;
  return match ? `${MONTHS[Number(match[2]) - 1]} ${match[1]}` : null;
};

/**
 * One project's page. The builder's number is not in this payload and never
 * will be: the enquiry card reveals it through the same flow and monthly
 * allowance as a listing's owner.
 */
export function ProjectDetailPage() {
  const project = useLoaderData<typeof loader>();
  const photos = project.media.filter((item) => item.kind === 'photo');
  const floorPlans = project.media.filter((item) => item.kind === 'floor_plan');
  const facts: Array<[string, string | null]> = [
    ['Stage', constructionLabel(project.constructionStatus)],
    ['Launched', monthYear(project.launchDate)],
    ['Possession', monthYear(project.possessionDate)],
    ['Land area', project.landAreaSqft ? formatArea(project.landAreaSqft) : null],
    ['Towers', project.towerCount ? String(project.towerCount) : null],
    ['Units', project.totalUnits ? String(project.totalUnits) : null],
    ['Unit types', bhkSummary(project.bedrooms) || null],
  ];

  return (
    <div className="property-container project-detail">
      <nav className="property-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/properties">Properties</Link> / <Link to="/properties/projects">Projects</Link> /{' '}
        <span aria-current="page">{project.name}</span>
      </nav>

      <ListingGallery title={project.name} photos={photos} />

      <div className="project-detail-layout">
        <div className="project-detail-main">
          <header className="project-detail-head">
            <span className="project-status" data-status={project.constructionStatus}>
              {constructionLabel(project.constructionStatus)}
            </span>
            <h1>{project.name}</h1>
            <p>
              by <Link to={`/properties/builders/${project.builder.slug}`}>{project.builder.name}</Link>
              {project.builder.isVerified ? (
                <span className="project-verified">
                  <PropertyIcon name="shield" /> Registration papers checked
                </span>
              ) : null}
            </p>
            <p className="project-card-place">
              <PropertyIcon name="pin" />
              {project.localityPublic}, {project.city}, {project.state}
            </p>
            <strong className="project-detail-price">{priceRange(project.pricePaiseFrom, project.pricePaiseTo)}</strong>
            {possessionLabel(project.possessionDate) ? <p>{possessionLabel(project.possessionDate)}</p> : null}
          </header>

          {project.reraNumber ? (
            <section className="project-rera-box" aria-labelledby="rera-heading">
              <h2 id="rera-heading">RERA</h2>
              <p>
                Registered with {project.reraState ?? 'the state'} RERA as <strong>{project.reraNumber}</strong>.
              </p>
              {/* The badge is ours to give: only after staff checked the number on the register. */}
              {project.isReraVerified ? (
                <span className="project-rera">
                  <PropertyIcon name="shield" /> RERA verified by Buy N Build
                </span>
              ) : (
                <p className="project-muted">Not yet checked by our team. Confirm it on the state RERA website.</p>
              )}
            </section>
          ) : null}

          <section className="property-section" aria-labelledby="units-heading">
            <h2 id="units-heading">Unit types and prices</h2>
            {project.configurations.length === 0 ? (
              <p className="project-muted">The builder has not listed unit types yet.</p>
            ) : (
              <div className="project-table-wrap" role="region" aria-label="Unit prices table" tabIndex={0}>
                <table className="project-table">
                  <thead>
                    <tr>
                      <th scope="col">Type</th>
                      <th scope="col">Carpet area</th>
                      <th scope="col">Built-up area</th>
                      <th scope="col">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {project.configurations.map((unit, index) => (
                      <tr key={index}>
                        <th scope="row">
                          {unit.bedrooms != null && unit.bedrooms > 0
                            ? `${unit.bedrooms} BHK `
                            : unit.bedrooms === 0
                              ? '1 RK '
                              : ''}
                          {propertyTypeLabel(unit.propertyType)}
                        </th>
                        <td>{unit.carpetAreaSqft ? formatArea(unit.carpetAreaSqft) : '—'}</td>
                        <td>{unit.builtUpAreaSqft ? formatArea(unit.builtUpAreaSqft) : '—'}</td>
                        <td>
                          {unit.pricePaiseFrom == null
                            ? 'On request'
                            : unit.pricePaiseTo != null && unit.pricePaiseTo !== unit.pricePaiseFrom
                              ? `${formatPropertyPrice(unit.pricePaiseFrom)} – ${formatPropertyPrice(unit.pricePaiseTo)}`
                              : `From ${formatPropertyPrice(unit.pricePaiseFrom)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="property-section" aria-labelledby="facts-heading">
            <h2 id="facts-heading">Project details</h2>
            <dl className="project-facts">
              {facts
                .filter((fact): fact is [string, string] => fact[1] !== null)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
            {project.description ? <p className="project-description">{project.description}</p> : null}
          </section>

          {floorPlans.length > 0 ? (
            <section className="property-section" aria-labelledby="plans-heading">
              <h2 id="plans-heading">Floor plans</h2>
              <ul className="project-plans">
                {floorPlans.map((plan, index) => (
                  <li key={plan.id}>
                    <a href={plan.url} target="_blank" rel="noopener noreferrer">
                      <img src={photoAt(plan.url, 480)} alt={`${project.name}, floor plan ${index + 1}`} loading="lazy" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {project.amenities.length > 0 ? (
            <section className="property-section" aria-labelledby="amenities-heading">
              <h2 id="amenities-heading">Amenities</h2>
              <ul className="project-amenities">
                {project.amenities.map((amenity) => (
                  <li key={amenity}>
                    <PropertyIcon name="shield" />
                    {amenity}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {project.latitude != null && project.longitude != null ? (
            <section className="property-section" aria-labelledby="map-heading">
              <h2 id="map-heading">Location</h2>
              <ListingAreaMap
                latitude={project.latitude}
                longitude={project.longitude}
                place={`${project.localityPublic}, ${project.city}`}
              />
            </section>
          ) : null}

          {project.listingCodes.length > 0 ? (
            <section className="property-section" aria-labelledby="listed-heading">
              <h2 id="listed-heading">Units listed in this project</h2>
              <ul className="project-listed">
                {project.listingCodes.map((code) => (
                  <li key={code}>
                    <Link to={`/properties/${code}`}>{code}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="project-detail-side" aria-label="Contact the builder">
          <RevealContactCard
            subjectType="project"
            subjectCode={project.projectCode}
            redirectTo={`/properties/projects/${project.projectCode}`}
            heading={`Contact ${project.builder.name}`}
            signInPrompt="Sign in to see the builder’s number"
            sharesWith="builder"
          />
          <ProjectEnquiryForm
            builderName={project.builder.name}
            projects={[{ projectCode: project.projectCode, name: project.name }]}
          />
          <section className="project-builder-card" aria-labelledby="builder-heading">
            <h2 id="builder-heading">{project.builder.name}</h2>
            {project.builder.establishedYear ? <p>Building since {project.builder.establishedYear}</p> : null}
            {project.builder.description ? <p>{project.builder.description}</p> : null}
            <Link className="property-outline-button" to={`/properties/builders/${project.builder.slug}`}>
              All projects by this builder
              <PropertyIcon name="arrow" />
            </Link>
          </section>
          <ReportProject projectCode={project.projectCode} />
        </aside>
      </div>
    </div>
  );
}

export default ProjectDetailPage;

export { RouteErrorBoundary as ErrorBoundary };
