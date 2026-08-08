export type ServiceAdCampaign = {
  id: string;
  placement: 'featured-strip' | 'sponsored-provider' | 'results-sidebar';
  advertiserName: string;
  disclosureLabel: 'Sponsored' | 'Ad';
  headline: string;
  supportingText?: string;
  image?: string;
  destination: string;
  active: boolean;
  category?: string;
  sponsoredProviderId?: string;
};
