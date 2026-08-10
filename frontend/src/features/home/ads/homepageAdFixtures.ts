import type { HomepageAdCampaign } from './types';

export const HOMEPAGE_MARKETPLACE_BANNERS: HomepageAdCampaign[] = [
  {
    id: 'hp-banner-01',
    placement: 'marketplace-banner',
    advertiserName: 'Tata Tiscon Steel',
    disclosureLabel: 'Sponsored',
    headline: 'Build Stronger Foundations with GreenPro Certified TMT Rebars',
    supportingText:
      'Direct site delivery across Telangana & Karnataka • Exclusive bulk pricing for Buy N Build members.',
    image: '/trade_contractor_banner.jpg',
    destination: '/materials?search=Steel',
    ctaLabel: 'Shop Now',
    active: true,
  },
  {
    id: 'hp-banner-02',
    placement: 'marketplace-banner',
    advertiserName: 'Inactive Brand',
    disclosureLabel: 'Ad',
    headline: 'Inactive Homepage Banner',
    destination: '/materials',
    active: false,
  },
];

export const HOMEPAGE_SPONSORED_DISCOVERY: HomepageAdCampaign[] = [
  {
    id: 'hp-sponsored-discovery-01',
    placement: 'sponsored-discovery',
    advertiserName: 'Asian Paints SmartCare',
    disclosureLabel: 'Sponsored',
    headline: 'Waterproofing Damp Proof Ultra — 10-Year Warranty',
    supportingText: 'Heavy-duty elastomeric coating for roofs and exterior walls.',
    image: '/ultratech_cement_bags.jpg',
    destination: '/materials?search=Paints',
    ctaLabel: 'View Product',
    active: true,
  },
];

export const HOMEPAGE_PROPERTY_FINANCE_ADS: HomepageAdCampaign[] = [
  {
    id: 'hp-finance-ad-01',
    placement: 'property-finance',
    advertiserName: 'HDFC Home Loans',
    disclosureLabel: 'Ad',
    headline: 'Instant Digital Home Loan Pre-Approval',
    supportingText:
      'Competitive interest rates starting from 8.35% p.a. with zero processing fee for Buy N Build buyers.',
    image: '/repairs_technician_banner.jpg',
    destination: '/properties?search=Loan',
    ctaLabel: 'Learn More',
    active: true,
  },
];

export const HOMEPAGE_FEATURED_PARTNERS: HomepageAdCampaign[] = [
  {
    id: 'hp-partner-01',
    placement: 'featured-partner',
    advertiserName: 'UltraTech Cement',
    disclosureLabel: 'Sponsored',
    headline: 'Authorized Cement Partner',
    image: '/ultratech_cement_bags.jpg',
    destination: '/materials?search=UltraTech',
    active: true,
  },
  {
    id: 'hp-partner-02',
    placement: 'featured-partner',
    advertiserName: 'Prestige Group',
    disclosureLabel: 'Sponsored',
    headline: 'Verified Real Estate Developer',
    image: '/prestige_high_fields.jpg',
    destination: '/properties?search=Prestige',
    active: true,
  },
  {
    id: 'hp-partner-03',
    placement: 'featured-partner',
    advertiserName: 'BuildRight Architects',
    disclosureLabel: 'Sponsored',
    headline: 'Certified Turnkey Partner',
    image: '/buildright_architects.jpg',
    destination: '/services?search=Architects',
    active: true,
  },
  {
    id: 'hp-partner-04',
    placement: 'featured-partner',
    advertiserName: 'Bosch Power Tools',
    disclosureLabel: 'Ad',
    headline: 'Official Equipment Partner',
    image: '/repairs_technician_banner.jpg',
    destination: '/materials?search=Tools',
    active: true,
  },
];

export const HOMEPAGE_ENTRY_POPUP_ADS: HomepageAdCampaign[] = [
  {
    id: 'hp-entry-popup-01',
    placement: 'website-entry-popup',
    advertiserName: 'Sobha Neopolis',
    disclosureLabel: 'Sponsored',
    headline: 'Sobha Neopolis — Greek Architecture Inspired Luxury Villas',
    supportingText:
      '80% open green space, 3 & 4 BHK luxury residences off Panathur Road. Explore private project details today.',
    image: '/hero_house_bg.jpg',
    destination: '/properties?search=Sobha',
    ctaLabel: 'View Project →',
    active: true,
  },
];
