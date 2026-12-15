import { Link } from 'react-router';
import { usePremium } from '../../../shared/api/premium.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

/**
 * Premium, free while we launch.
 *
 * The price itself is on the Premium page, next to "free during launch"; a
 * banner that quoted it would read as a charge. The allowance is the admin's
 * setting, never a number typed here.
 */
export function PremiumBanner() {
  const premium = usePremium();
  if (premium === null || !premium.isEnabled) return null;
  return (
    <div className="marketplace-container marketplace-premium-wrap">
      <section className="marketplace-premium" aria-labelledby="premium-heading">
        <div className="marketplace-premium-grid">
          <div>
            <p className="marketplace-premium-label">Buy N Build Premium</p>
            <h2 id="premium-heading">
              Unlock more value
              <br />
              on your construction journey.
            </h2>
            <p>Free while we launch. See what it costs and what you get.</p>
            <Link to="/premium" className="marketplace-button">
              See Premium
            </Link>
          </div>
          <div className="marketplace-premium-benefits">
            <div>
              <MarketplaceIcon name="layers" />
              <h3>Contact numbers</h3>
              <p>
                {premium.freeMonthlyReveals === undefined
                  ? 'Every account sees owner contact numbers each month, free.'
                  : `Every account sees ${premium.freeMonthlyReveals} contact numbers a month, free.`}
              </p>
            </div>
            <div>
              <MarketplaceIcon name="check" />
              <h3>Pricing</h3>
              <p>Free during launch. Nothing is charged without asking you first.</p>
            </div>
            <div>
              <MarketplaceIcon name="phone" />
              <h3>Contact allowance</h3>
              <p>See your remaining reveals in your account</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
