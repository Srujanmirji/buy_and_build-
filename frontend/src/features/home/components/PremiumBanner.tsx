import { Link } from 'react-router';
import { PropertyIcon } from '../../properties/components/PropertyIcon';

export function PremiumBanner() {
  return (
    <section className="home-container home-premium" aria-labelledby="home-premium-heading">
      <div className="home-premium-copy">
        <p className="home-eyebrow">Buy N Build Premium</p>
        <h2 id="home-premium-heading">
          Unlock more value
          <br />
          on your construction journey.
        </h2>
        <p>Explore membership options for your next project.</p>
        <Link to="/account" className="home-button">
          Explore Premium <PropertyIcon name="arrow" />
        </Link>
      </div>
      <div className="home-premium-details">
        <div>
          <PropertyIcon name="key" />
          <h3>Contact access</h3>
          <p>Explore membership plans</p>
        </div>
        <div>
          <PropertyIcon name="building" />
          <h3>Build your business</h3>
          <p>Seller membership options</p>
        </div>
        <div>
          <PropertyIcon name="shield" />
          <h3>Your account</h3>
          <p>Manage your membership</p>
        </div>
      </div>
    </section>
  );
}
