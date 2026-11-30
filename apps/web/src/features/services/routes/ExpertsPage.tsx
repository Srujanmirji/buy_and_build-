import { ReferenceDirectory } from '../components/ReferenceDirectory';
import { useSearchParams } from 'react-router';
import { ServicesHome } from '../components/ServicesHome';
export default function ExpertsPage() {
  const [params] = useSearchParams();
  return [...params.keys()].length === 0 ? <ServicesHome expert /> : <ReferenceDirectory expert />;
}
