import type { HomepageAdCampaign } from './types';

/**
 * What the homepage's ad slots carry today: one promo of our own.
 *
 * The slots used to be filled with Tata, HDFC, UltraTech, Prestige, Bosch and
 * a Sobha pop-up — brands with no deal with Buy N Build, shown as paying
 * sponsors. A real advertiser goes in here, clearly labelled, when one signs.
 */
export const HOMEPAGE_MARKETPLACE_BANNERS: HomepageAdCampaign[] = [
  {
    id: 'hp-house-list-property',
    placement: 'marketplace-banner',
    advertiserName: 'Buy N Build',
    disclosureLabel: 'From Buy N Build',
    headline: 'Selling or renting out a property?',
    supportingText: 'List it free. Buyers contact you directly, with no brokerage.',
    image: '/hero_house_bg.jpg',
    destination: '/seller',
    ctaLabel: 'List your property',
    active: true,
  },
];

export const HOMEPAGE_SPONSORED_DISCOVERY: HomepageAdCampaign[] = [];
export const HOMEPAGE_PROPERTY_FINANCE_ADS: HomepageAdCampaign[] = [];
