import type { MetaFunction } from 'react-router';
import { useSearchParams } from 'react-router';
import { ReferenceDirectory } from '../components/ReferenceDirectory';
import { ServicesHome } from '../components/ServicesHome';

export const meta: MetaFunction = () => [
  { title: 'Local services and tradespeople — Buy N Build' },
  {
    name: 'description',
    content:
      'Find construction workers, home repair specialists and other local service providers near you, with ratings and reviews.',
  },
];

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
