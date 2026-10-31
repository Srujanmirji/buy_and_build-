import { Link } from 'react-router';
import type { MetaFunction } from 'react-router';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PropertyIcon } from '../components/PropertyIcon';

export const meta: MetaFunction = () => [
  { title: 'New projects and builders — Buy N Build' },
  // Nothing to rank yet; the page should not stand in for real project pages.
  { name: 'robots', content: 'noindex, follow' },
];

/**
 * Projects and builders need data we do not hold yet — a project, its
 * towers, its floor plans and its builder. Until they exist the page says so
 * and sends the buyer to what does exist, rather than showing sample projects.
 */
export function ProjectsPage() {
  return (
    <div className="property-container property-tools-page">
      <header className="property-page-intro">
        <h1>New projects and builders</h1>
        <p>
          Project pages with floor plans, builder profiles and launch dates are not on Buy N Build
          yet. We will not show sample projects in the meantime.
        </p>
      </header>
      <div className="property-empty" role="status">
        <PropertyIcon name="building" />
        <h2>Homes still being built are already listed.</h2>
        <p>Owners, agents and builders post under-construction homes as single listings.</p>
        <div className="property-empty-actions">
          <Link
            className="property-primary-button"
            to="/properties/search?possession=under_construction"
          >
            Under-construction homes
          </Link>
          <Link className="property-outline-button" to="/agent">
            Builder? List with us
            <PropertyIcon name="arrow" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default ProjectsPage;

export { RouteErrorBoundary as ErrorBoundary };
