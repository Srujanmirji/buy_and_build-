import { Link } from 'react-router';
import { usePremium } from '../../../shared/api/premium.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

/**
 * What Premium is, without what it costs.
 *
 * The membership price is not confirmed yet, so no price is shown — not the
 * monthly figure, and not the free-months offer, which only means something
 * with a price after it. The admin settings still hold the price for the day
 * it is decided; this banner says nothing about it until then.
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
            <p>See what membership includes in your account.</p>
            <Link to="/account" className="marketplace-button">
              Get Premium
            </Link>
          </div>
          <div className="marketplace-premium-benefits">
            <div>
              <MarketplaceIcon name="layers" />
              <h3>More contact numbers</h3>
              <p>Free accounts see five a month. Premium lifts that limit.</p>
            </div>
            <div>
              <MarketplaceIcon name="check" />
              <h3>Pricing</h3>
              <p>The plan price is being finalised.</p>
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
