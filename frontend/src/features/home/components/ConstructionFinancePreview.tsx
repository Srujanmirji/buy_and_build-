import { Link } from 'react-router';
import { MarketplaceIcon } from './MarketplaceIcon';

/** A labelled concept until an actual finance advertiser supplies an offer. */
export function ConstructionFinancePreview() {
  return (
    <aside
      className="marketplace-container marketplace-promo-wrap"
      aria-label="Construction finance demo"
    >
      <div className="marketplace-promo">
        <div className="marketplace-promo-illustration" aria-hidden="true">
          <MarketplaceIcon name="home" />
        </div>
        <div className="marketplace-promo-copy">
          <p className="marketplace-promo-label">Demo promotion</p>
          <h2>Planning your home construction budget?</h2>
          <p>
            A preview of future financing offers. Loan applications and pre-approval are not
            available here.
          </p>
        </div>
        <Link to="/support" className="marketplace-button marketplace-button-outline">
          Contact support
          <MarketplaceIcon name="arrow" />
        </Link>
      </div>
    </aside>
  );
}
