import { useEffect } from 'react';
import { HeroSection } from './components/HeroSection';
import { FeaturedDiscovery } from './components/FeaturedDiscovery';
import { HowItWorks } from './components/HowItWorks';
import { PremiumBanner } from './components/PremiumBanner';
import { MobileAppSection } from './components/MobileAppSection';
import { TrustBar } from './components/TrustBar';
import { HomepageMarketplaceBanner } from './components/HomepageMarketplaceBanner';
import { HomepageFeaturedPartners } from './components/HomepageFeaturedPartners';
import { HomepageEntryAdModal } from './components/HomepageEntryAdModal';
import {
  HOMEPAGE_MARKETPLACE_BANNERS,
  HOMEPAGE_FEATURED_PARTNERS,
  HOMEPAGE_ENTRY_POPUP_ADS,
} from './ads/homepageAdFixtures';

export function HomePage() {
  useEffect(() => {
    document.title = "Buy N Build — India's 3-in-1 Marketplace";
  }, []);

  return (
    <div className="w-full">
      <HeroSection />
      <TrustBar />
      {/* Placement 1: Sponsored Banner below the hero */}
      <HomepageMarketplaceBanner campaign={HOMEPAGE_MARKETPLACE_BANNERS.find((b) => b.active)} />
      <FeaturedDiscovery />
      <HowItWorks />
      <PremiumBanner />
      {/* Placement 4: Featured Partners section near bottom of homepage */}
      <HomepageFeaturedPartners campaigns={HOMEPAGE_FEATURED_PARTNERS} />
      <MobileAppSection />
      {/* Placement 5: Website Entry Pop-up Modal */}
      <HomepageEntryAdModal campaign={HOMEPAGE_ENTRY_POPUP_ADS.find((b) => b.active)} />
    </div>
  );
}
