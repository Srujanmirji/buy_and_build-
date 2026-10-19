import { useEffect } from 'react';
import { HeroSection } from './components/HeroSection';
import { FeaturedDiscovery } from './components/FeaturedDiscovery';
import { PremiumBanner } from './components/PremiumBanner';
import { CategoryDiscovery } from './components/CategoryDiscovery';

export function HomePage() {
  useEffect(() => {
    document.title = "Buy N Build — India's 3-in-1 Marketplace";
  }, []);

  return (
    <div className="bnb-home">
      <HeroSection />
      <CategoryDiscovery />
      <FeaturedDiscovery />
      <PremiumBanner />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default HomePage;
