import type { MetaFunction } from 'react-router';
import { ReferenceDirectory } from '../components/ReferenceDirectory';
import { useSearchParams } from 'react-router';
import { ServicesHome } from '../components/ServicesHome';

export const meta: MetaFunction = () => [
  { title: 'Expert advisors — Buy N Build' },
  {
    name: 'description',
    content:
      'Civil engineers, architects, tax consultants and other expert advisors for building and buying property.',
  },
];
export default function ExpertsPage() {
  const [params] = useSearchParams();
  return [...params.keys()].length === 0 ? <ServicesHome expert /> : <ReferenceDirectory expert />;
}
