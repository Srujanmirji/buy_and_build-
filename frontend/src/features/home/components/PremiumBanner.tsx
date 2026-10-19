import { Link } from 'react-router';
import { usePremium } from '../../../lib/premium.client';
import { formatINR } from '../../../lib/formatters';
import { MarketplaceIcon } from './MarketplaceIcon';

export function PremiumBanner() {
  const premium = usePremium();
  if (premium === null || !premium.isEnabled || premium.pricePaise === null) return null;
  const priceLabel = `${formatINR(premium.pricePaise)}/month`;
  const hasFreeMonths = (premium.freeTrialMonths ?? 0) > 0;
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
            <p>Explore membership and review the current offer in your account.</p>
            <Link to="/account" className="marketplace-button">
              Get Premium
            </Link>
          </div>
          <div className="marketplace-premium-benefits">
            <div>
              <MarketplaceIcon name="layers" />
              <h3>Current membership</h3>
              <p>{priceLabel}</p>
            </div>
            <div>
              <MarketplaceIcon name="check" />
              <h3>{hasFreeMonths ? 'Introductory offer' : 'Plan details'}</h3>
              <p>
                {hasFreeMonths
                  ? `First ${premium.freeTrialMonths} months free, then ${priceLabel}`
                  : 'Review your offer in your account'}
              </p>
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
