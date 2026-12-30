import { Suspense } from 'react';
import { Link, Outlet, ScrollRestoration } from 'react-router';
import { SkipLink } from '../../../shared/components/SkipLink';
import { RouteFocus } from '../../../shared/components/RouteFocus';
import { NavigationStatus } from '../../../shared/components/NavigationStatus';
import { LoadingFallback } from '../../../shared/components/LoadingFallback';
import { StorageNotice } from '../../../shared/components/StorageNotice';
import { AppearanceControl } from '../../../shared/components/AppearanceControl';
import { PropertyBrand, PropertyHeader } from '../components/PropertyHeader';
import '../properties.css';

/**
 * The properties section's own shell: a property header and footer in place of
 * the marketplace ones, so a home-seeker sees property navigation rather than
 * cement and plumbers. The rest of what AppShell guarantees still applies.
 */
export function PropertyLayout() {
  return (
    <div className="property-marketplace">
      <ScrollRestoration />
      <SkipLink />
      <RouteFocus />
      <NavigationStatus />
      <PropertyHeader />
      {/* A screen tall at least, for the reason AppShell gives. */}
      <main id="main-content" tabIndex={-1} className="min-h-[100svh]">
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="property-footer">
        <div className="property-container property-footer-grid">
          <div>
            <PropertyBrand />
            <p>
              A place to find your next home.
              <br />
              Buy, rent, or list with Buy N Build.
            </p>
            <AppearanceControl className="mt-3" />
          </div>
          {[
            {
              title: 'Property',
              links: [
                ['Buy a home', '/properties'],
                ['Rent a home', '/properties?tab=rent'],
                ['Plots and land', '/properties?tab=plots'],
                ['Commercial', '/properties?tab=commercial'],
                ['Cities and localities', '/properties/in'],
              ],
            },
            {
              title: 'Company',
              links: [
                ['About', '/about'],
                ['Contact', '/contact'],
                ['Help and support', '/support'],
              ],
            },
            {
              title: 'For owners & agents',
              links: [
                ['Post Property', '/properties/post'],
                ['Your listings', '/account/listings'],
                ['Become an agent', '/agent'],
                ['My account', '/account'],
              ],
            },
          ].map((group) => (
            <div key={group.title}>
              <h2>{group.title}</h2>
              {group.links.map(([label, href]) => (
                <Link key={label} to={href}>
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="property-container property-footer-bottom">
          <span>© {new Date().getFullYear()} Buy N Build</span>
          <nav aria-label="Property legal links">
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/support">Help</Link>
          </nav>
        </div>
      </footer>
      <StorageNotice />
    </div>
  
  );
}

// Route module: the framework renders the default export for this path.
export default PropertyLayout;
