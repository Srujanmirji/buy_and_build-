import { publicUrl } from '../../../shared/lib/public-url';
import { data } from 'react-router';
import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from 'react-router';
import { isAdminHost } from '../../../shared/lib/admin-host';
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
/** The address search engines should index this page under, from the request. */
export function loader({ request }: LoaderFunctionArgs) {
  // On the admin host `/` is the console, which no cache may hand to anyone else.
  const isConsole = isAdminHost(request.headers.get('host'));
  return data(
    { isAdminHost: isConsole, canonicalUrl: new URL('/', publicUrl(request)).toString() },
    { headers: { 'Cache-Control': isConsole ? 'no-store' : PUBLIC_PAGE_CACHE } },
  );
}

const HOME_TITLE = "Buy N Build — India's 3-in-1 Marketplace";
const HOME_DESCRIPTION =
  'Properties for sale and rent, construction materials from local sellers, and trusted local tradespeople — in one marketplace.';

export const meta: MetaFunction<typeof loader> = ({ data }) => data?.isAdminHost ? [{ title: 'Admin — Buy N Build' }] : [
  { title: HOME_TITLE },
  { name: 'description', content: HOME_DESCRIPTION },
  ...(data
    ? [
        { tagName: 'link', rel: 'canonical', href: data.canonicalUrl },
        { property: 'og:url', content: data.canonicalUrl },
        {
          property: 'og:image',
          content: new URL('/hd_architectural_villa.jpg', data.canonicalUrl).toString(),
        },
      ]
    : []),
  { property: 'og:type', content: 'website' },
  { property: 'og:site_name', content: 'Buy N Build' },
  { property: 'og:title', content: HOME_TITLE },
  { property: 'og:description', content: HOME_DESCRIPTION },
];

/**
 * The same shell for every visitor: location and sign-in are read in the
 * browser after hydration, so the edge can serve it instead of a cold render.
 */
export const headers: HeadersFunction = ({ loaderHeaders }) => ({
  'Cache-Control': loaderHeaders.get('Cache-Control') ?? PUBLIC_PAGE_CACHE,
});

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

// The route module for `/` is app/HomeRoute.tsx, which renders this.
export default HomePage;
