import { Link } from 'react-router';
import { HomeBrand } from './HomeBrand';
import { PropertyIcon } from '../../properties/components/PropertyIcon';

export function HomeFooter() {
  return (
    <footer className="home-footer">
      <div className="home-container home-footer-grid">
        <div>
          <HomeBrand />
          <p>India&apos;s construction marketplace for properties, materials and services.</p>
        </div>
        <nav aria-label="Marketplace">
          <h2>Marketplace</h2>
          <Link to="/properties">Properties</Link>
          <Link to="/materials">Building Materials</Link>
          <Link to="/services">Local Services</Link>
          <Link to="/seller">Become a Seller</Link>
        </nav>
        <nav aria-label="Legal and company">
          <h2>Support</h2>
          <Link to="/about">About Us</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/support">Support</Link>
          <Link to="/terms">Terms of Service</Link>
          <Link to="/privacy">Privacy Policy</Link>
        </nav>
        <div className="home-footer-start">
          <h2>Your next project starts here</h2>
          <p>Search, discover and connect in one place.</p>
          <Link className="home-text-link" to="/properties">
            Explore the marketplace <PropertyIcon name="arrow" />
          </Link>
        </div>
      </div>
      <div className="home-container home-footer-bottom">
        <span>© {new Date().getFullYear()} Buy N Build. All rights reserved.</span>
        <span>Made for a better, smarter India.</span>
      </div>
    </footer>
  );
}
