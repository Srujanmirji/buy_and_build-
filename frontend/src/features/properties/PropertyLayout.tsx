import { Suspense } from 'react';
import { Link, Outlet } from 'react-router';
import { SkipLink } from '../../app/SkipLink';
import { LoadingFallback } from '../../app/LoadingFallback';
import { PropertyBrand, PropertyHeader } from './components/PropertyHeader';
import './properties.css';

export function PropertyLayout() {
  return (
    <div className="property-marketplace">
      <SkipLink />
      <PropertyHeader />
      <main id="main-content" tabIndex={-1}>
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
          </div>
          {[
            {
              title: 'Property',
              links: [
                ['Buy a home', '/properties?intent=buy'],
                ['Rent a home', '/properties?intent=rent'],
                ['Plots and land', '/properties?intent=plots'],
                ['Commercial', '/properties?intent=commercial'],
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
                ['Post Property', '/seller'],
                ['Seller Dashboard', '/seller'],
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
    </div>
  );
}
