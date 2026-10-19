export interface AdCampaign {
  id: string;
  placement: 'banner_below_categories' | 'sponsored_product' | 'featured_brands';
  advertiserName: string;
  label: 'Sponsored' | 'Ad' | 'From Buy N Build';
  headline: string;
  description?: string;
  imageUrl?: string;
  brandLogoUrl?: string;
  ctaText: string;
  destinationUrl: string;
  isActive: boolean;
  sponsoredProductId?: string;
}
