import type { ServiceAdCampaign } from './types';

/**
 * One promo of our own. These slots used to show invented businesses
 * (BuildPro, VoltMax, Apex Interiors) and Bosch and ToughBuilt as sponsors.
 */
export const SERVICE_FEATURED_STRIP_ADS: ServiceAdCampaign[] = [
  {
    id: 'services-house-list-business',
    placement: 'featured-strip',
    advertiserName: 'Buy N Build',
    disclosureLabel: 'From Buy N Build',
    headline: 'Run a plumbing, electrical or contracting business?',
    supportingText: 'List it free. Customers find you by trade and area.',
    destination: '/services/list-your-business',
    ctaLabel: 'List your business free',
    active: true,
  },
];

export const SERVICE_SPONSORED_PROVIDERS: ServiceAdCampaign[] = [];
export const SERVICE_SIDEBAR_ADS: ServiceAdCampaign[] = [];
