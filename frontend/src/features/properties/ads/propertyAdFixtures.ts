import type { PropertyAdCampaign } from './types';

export const PROPERTY_SPONSORED_BANNERS: PropertyAdCampaign[] = [
  {
    id: 'prop-banner-01',
    placement: 'results-banner',
    advertiserName: 'Prestige Group',
    disclosureLabel: 'Sponsored',
    headline: 'Prestige Park Grove — Luxury 3 & 4 BHK Apartments in Whitefield',
    supportingText:
      'Exclusive pre-launch prices starting ₹1.4 Cr • Free Modular Kitchen & ACs on Spot Booking.',
    image: '/lodha_bellevue.jpg',
    destination: '/properties?search=Prestige',
    active: true,
  },
  {
    id: 'prop-banner-02',
    placement: 'results-banner',
    advertiserName: 'Sobha Developers',
    disclosureLabel: 'Ad',
    headline: 'Sobha Neopolis — Greek Architecture Inspired Villas',
    supportingText: '80% Open Green Space • Off Panathur Road, East Bangalore.',
    image: '/hero_house_bg.jpg',
    destination: '/properties?search=Sobha',
    active: false,
  },
];

export const PROPERTY_SPONSORED_LISTINGS: PropertyAdCampaign[] = [
  {
    id: 'prop-sponsored-listing-01',
    placement: 'sponsored-listing',
    advertiserName: 'Brigade Group',
    disclosureLabel: 'Sponsored',
    headline: 'Brigade Citadel — 3 BHK Premium Residences in Moti Nagar',
    supportingText: '53-Acre Integrated Township with 100,000 sq.ft Clubhouse.',
    image: '/lodha_bellevue.jpg',
    destination: '/properties?search=Brigade',
    active: true,
    sponsoredPropertyId: 'prop-101',
  },
  {
    id: 'prop-sponsored-listing-02',
    placement: 'sponsored-listing',
    advertiserName: 'Inactive Developer',
    disclosureLabel: 'Ad',
    headline: 'Inactive Property Listing',
    supportingText: 'Should not appear when active is false',
    image: '/hero_house_bg.jpg',
    destination: '/properties',
    active: false,
  },
];

export const PROPERTY_SIDEBAR_ADS: PropertyAdCampaign[] = [
  {
    id: 'prop-sidebar-ad-01',
    placement: 'sidebar',
    advertiserName: 'SBI Home Loans',
    disclosureLabel: 'Ad',
    headline: 'Instant Digital Home Loan Sanction',
    supportingText:
      'Lowest interest rates starting @ 8.35% p.a. Zero processing fee for Buy N Build buyers.',
    image: '/trade_contractor_banner.jpg',
    destination: '/properties?search=Loans',
    active: true,
  },
  {
    id: 'prop-sidebar-ad-02',
    placement: 'sidebar',
    advertiserName: 'Livspace Interiors',
    disclosureLabel: 'Sponsored',
    headline: 'Full Home Turnkey Interiors in 45 Days',
    supportingText: '10-Year Warranty • Flat 15% OFF for new property owners.',
    image: '/buildright_architects.jpg',
    destination: '/properties?search=Interiors',
    active: true,
  },
  {
    id: 'prop-sidebar-ad-03',
    placement: 'sidebar',
    advertiserName: 'Inactive Financial Partner',
    disclosureLabel: 'Ad',
    headline: 'Inactive Sidebar Ad',
    supportingText: 'Should not render',
    destination: '/properties',
    active: false,
  },
];
