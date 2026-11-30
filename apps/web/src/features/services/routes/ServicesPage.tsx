import { useSearchParams } from 'react-router';
import { ReferenceDirectory } from '../components/ReferenceDirectory';
import { ServicesHome } from '../components/ServicesHome';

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
