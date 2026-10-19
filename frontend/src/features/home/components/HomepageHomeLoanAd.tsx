import type { HomepageAdCampaign } from '../ads/types';
import { MarketplaceIcon } from './MarketplaceIcon';

export function HomepageHomeLoanAd({ campaign }: { campaign?: HomepageAdCampaign }) {
  if (!campaign || !campaign.active) return null;
  return (
    <section
      aria-label={`Home Loan Advertisement by ${campaign.advertiserName}`}
      className="marketplace-promo"
      data-testid="homepage-home-loan-ad"
    >
      <div className="marketplace-promo-illustration" aria-hidden="true">
        <MarketplaceIcon name="home" />
      </div>
      <div className="marketplace-promo-copy">
        <p className="marketplace-promo-label">
          <span>{campaign.disclosureLabel}</span> · {campaign.advertiserName}
        </p>
        <h2>{campaign.headline}</h2>
        {campaign.supportingText && <p>{campaign.supportingText}</p>}
      </div>
      <a href={campaign.destination} className="marketplace-button">
        {campaign.ctaLabel || 'Learn More'}
        <MarketplaceIcon name="arrow" />
      </a>
    </section>
  );
}
