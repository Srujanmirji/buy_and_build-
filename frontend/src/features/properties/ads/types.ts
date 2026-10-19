export type PropertyAdCampaign = {
  id: string;
  placement: 'results-banner' | 'sponsored-listing' | 'sidebar';
  advertiserName: string;
  disclosureLabel: 'Sponsored' | 'Ad' | 'From Buy N Build';
  headline: string;
  supportingText?: string;
  image?: string;
  destination: string;
  ctaLabel?: string;
  active: boolean;
  sponsoredPropertyId?: string;
};
