import type { AdCampaign } from './types';

/**
 * One promo of our own. These slots used to carry UltraTech, CenturyPly,
 * Polycab and Jindal as paying sponsors ("India's No. 1 Cement
 * Manufacturer") — none of them advertise with Buy N Build.
 */
export const SPONSORED_BANNERS: AdCampaign[] = [
  {
    id: 'materials-house-become-seller',
    placement: 'banner_below_categories',
    advertiserName: 'Buy N Build',
    label: 'From Buy N Build',
    headline: 'Sell cement, steel or fittings?',
    description: 'Become a seller and reach buyers ordering for their sites in your area.',
    ctaText: 'Become a seller',
    destinationUrl: '/seller',
    isActive: true,
  },
];

export const SPONSORED_PRODUCT_CAMPAIGNS: AdCampaign[] = [];
export const FEATURED_BRAND_CAMPAIGNS: AdCampaign[] = [];
