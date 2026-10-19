import type { PropertyAdCampaign } from './types';

/**
 * One promo of our own. These slots used to show Prestige, Brigade, SBI and
 * Livspace — none of them advertisers — including Whitefield projects on a
 * Hubballi search.
 */
export const PROPERTY_SPONSORED_BANNERS: PropertyAdCampaign[] = [
  {
    id: 'prop-house-list-property',
    placement: 'results-banner',
    advertiserName: 'Buy N Build',
    disclosureLabel: 'From Buy N Build',
    headline: 'Own a property in this city?',
    supportingText: 'List it free and get calls from buyers directly.',
    image: '/hero_house_bg.jpg',
    destination: '/seller',
    ctaLabel: 'List your property free',
    active: true,
  },
];

export const PROPERTY_SPONSORED_LISTINGS: PropertyAdCampaign[] = [];
export const PROPERTY_SIDEBAR_ADS: PropertyAdCampaign[] = [];
