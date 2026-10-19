import { Link } from 'react-router';
import { BrandLogo } from '../../../app/BrandLogo';
import { MarketplaceIcon } from './MarketplaceIcon';

export function MobileAppPreview() {
  return (
    <section
      className="marketplace-section marketplace-mobile-section"
      aria-labelledby="mobile-app-heading"
    >
      <div className="marketplace-container marketplace-mobile-grid">
        <div>
          <h2 id="mobile-app-heading">
            Your construction marketplace.
            <br />
            Always within reach.
          </h2>
          <p>
            Find property, browse building materials, and discover local professionals from your
            phone.
          </p>
          <p className="marketplace-app-availability">
            Mobile app downloads are not available yet. Explore Buy N Build in your mobile browser
            today.
          </p>
          <Link to="/materials" className="marketplace-button marketplace-button-outline">
            Explore the marketplace
            <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        <div
          className="marketplace-phone-scene"
          aria-label="Illustrative mobile marketplace preview"
        >
          <div className="marketplace-phone">
            <div className="marketplace-phone-speaker" />
            <div className="marketplace-phone-screen">
              <BrandLogo compact />
              <span className="marketplace-phone-preview-label">Marketplace preview</span>
              <img src="/hero-architecture.png" alt="" loading="lazy" width="1536" height="1024" />
              <strong>What will you build next?</strong>
              <span>Property. Materials. Local expertise.</span>
              <div className="marketplace-phone-categories">
                <MarketplaceIcon name="home" />
                <MarketplaceIcon name="box" />
                <MarketplaceIcon name="tool" />
              </div>
              <p>
                Everything you need,
                <br />
                in one place.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
