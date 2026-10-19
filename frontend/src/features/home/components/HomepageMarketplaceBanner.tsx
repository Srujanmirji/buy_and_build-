import type { HomepageAdCampaign } from '../ads/types';
import { MarketplaceIcon } from './MarketplaceIcon';

export function HomepageMarketplaceBanner({ campaign }: { campaign?: HomepageAdCampaign }) {
  if (!campaign || !campaign.active) return null;
  return (
    <section
      className="marketplace-container marketplace-promo-wrap"
      aria-label={
        campaign.disclosureLabel === 'From Buy N Build'
          ? 'From Buy N Build'
          : `Advertisement: ${campaign.advertiserName}`
      }
      data-testid="homepage-marketplace-banner"
    >
      <div className="marketplace-promo">
        <div className="marketplace-promo-illustration" aria-hidden="true">
          <MarketplaceIcon name="home" />
        </div>
        <div className="marketplace-promo-copy">
          <p className="marketplace-promo-label">
            <span>{campaign.disclosureLabel}</span>
            {campaign.disclosureLabel !== 'From Buy N Build' && ` · ${campaign.advertiserName}`}
          </p>
          <h2>{campaign.headline}</h2>
          {campaign.supportingText && <p>{campaign.supportingText}</p>}
        </div>
        <a href={campaign.destination} className="marketplace-button">
          {campaign.ctaLabel || 'Learn More'}
          <MarketplaceIcon name="arrow" />
        </a>
      </div>
    </section>
  );
}
