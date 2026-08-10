export type PropertyAdCampaign = {
  id: string;
  placement: 'results-banner' | 'sponsored-listing' | 'sidebar';
  advertiserName: string;
  disclosureLabel: 'Sponsored' | 'Ad';
  headline: string;
  supportingText?: string;
  image?: string;
  destination: string;
  active: boolean;
  sponsoredPropertyId?: string;
};
