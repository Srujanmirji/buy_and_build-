import type { MetaFunction } from 'react-router';
import { useSearchParams } from 'react-router';
import { ReferenceDirectory } from '../components/ReferenceDirectory';
import { ServicesHome } from '../components/ServicesHome';
import { isPlainAddress, pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches, location }) =>
  publicPageTags({
    title: 'Local services and tradespeople — Buy N Build',
    description:
      'Find construction workers, home repair specialists and other local service providers near you, and get in touch with them directly.',
    url: pageUrl(matches, '/services'),
    isIndexed: isPlainAddress(location.search),
  });

/**
 * /services opens on the catalogue's sections. Any search or filter in the
 * address — a tile, the search box, a menu link — shows the results instead,
 * so every existing link to /services?… still lands on results.
 */
export function ServicesPage() {
  const [params] = useSearchParams();
  return [...params.keys()].length === 0 ? <ServicesHome /> : <ReferenceDirectory expert={false} />;
}
export default ServicesPage;
