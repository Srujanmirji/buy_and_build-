import type { MetaFunction } from 'react-router';
import { ReferenceDirectory } from '../components/ReferenceDirectory';
import { useSearchParams } from 'react-router';
import { ServicesHome } from '../components/ServicesHome';
import { isPlainAddress, pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches, location }) =>
  publicPageTags({
    title: 'Expert advisors — Buy N Build',
    description:
      'Civil engineers, architects, tax consultants and other expert advisors for building and buying property.',
    url: pageUrl(matches, '/services/experts'),
    isIndexed: isPlainAddress(location.search),
  });
export default function ExpertsPage() {
  const [params] = useSearchParams();
  return [...params.keys()].length === 0 ? <ServicesHome expert /> : <ReferenceDirectory expert />;
}
