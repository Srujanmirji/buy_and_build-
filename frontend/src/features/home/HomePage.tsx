import { useEffect } from 'react';
import { HeroSection } from './components/HeroSection';
import { CategoryDiscovery } from './components/CategoryDiscovery';
import { FeaturedDiscovery } from './components/FeaturedDiscovery';
import { PremiumBanner } from './components/PremiumBanner';
import './home.css';

export function HomePage() {
  useEffect(() => {
    document.title = "Buy N Build — India's 3-in-1 Marketplace";
  }, []);

  return (
    <div className="home-page">
      <HeroSection />
      <CategoryDiscovery />
      <FeaturedDiscovery />
      <PremiumBanner />
    </div>
  );
}
