import type { MetaFunction } from 'react-router';
import { HeroSection } from '../components/HeroSection';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { FeaturedDiscovery } from '../components/FeaturedDiscovery';
import { PremiumBanner } from '../components/PremiumBanner';
import { CategoryDiscovery } from '../components/CategoryDiscovery';

/**
 * The homepage's title, written on the server. It used to be set by an effect
 * after the page loaded, so the HTML every crawler and link preview read said
 * only "Buy N Build".
 */
export const meta: MetaFunction = () => [
  { title: "Buy N Build — India's 3-in-1 Marketplace" },
  {
    name: 'description',
    content:
      'Properties for sale and rent, construction materials from local sellers, and trusted local tradespeople — in one marketplace.',
  },
];

/**
 * The same shell for every visitor: location and sign-in are read in the
 * browser after hydration, so the edge can serve it instead of a cold render.
 */
export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export function HomePage() {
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
