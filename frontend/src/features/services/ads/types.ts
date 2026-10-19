export type ServiceAdCampaign = {
  id: string;
  placement: 'featured-strip' | 'sponsored-provider' | 'results-sidebar';
  advertiserName: string;
  disclosureLabel: 'Sponsored' | 'Ad' | 'From Buy N Build';
  headline: string;
  supportingText?: string;
  image?: string;
  destination: string;
  ctaLabel?: string;
  active: boolean;
  category?: string;
  sponsoredProviderId?: string;
};
