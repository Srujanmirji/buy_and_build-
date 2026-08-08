import { useEffect } from 'react';
import { HeroSection } from './components/HeroSection';
import { CategoryDiscovery } from './components/CategoryDiscovery';
import { FeaturedDiscovery } from './components/FeaturedDiscovery';
import { HowItWorks } from './components/HowItWorks';
import { PremiumBanner } from './components/PremiumBanner';
import { MobileAppSection } from './components/MobileAppSection';
import { TrustBar } from './components/TrustBar';

export function HomePage() {
  useEffect(() => {
    document.title = "Buy N Build — India's 3-in-1 Marketplace";
  }, []);

  return (
    <div className="w-full">
      <HeroSection />
      <CategoryDiscovery />
      <FeaturedDiscovery />
      <HowItWorks />
      <PremiumBanner />
      <MobileAppSection />
      <TrustBar />
    </div>
  );
}
