export type HomepageAdCampaign = {
  id: string;
  placement:
    | 'marketplace-banner'
    | 'sponsored-discovery'
    | 'property-finance'
    | 'featured-partner'
    | 'website-entry-popup';
  advertiserName: string;
  disclosureLabel: 'Sponsored' | 'Ad' | 'From Buy N Build';
  headline: string;
  supportingText?: string;
  image?: string;
  destination: string;
  ctaLabel?: string;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
};
