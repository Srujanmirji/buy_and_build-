import { useNavigate } from 'react-router';
import { ServicesDialog } from '../components/ReferenceServices';
import { ProviderEnquiryForm } from '../components/ProviderEnquiryForm';
export default function ProviderEnquiryPage() {
  const navigate = useNavigate();
  return (
    <div className="services-reference">
      <ServicesDialog title="Become a service provider" onClose={() => navigate('/services')}>
        <ProviderEnquiryForm onClose={() => navigate('/services')} />
      </ServicesDialog>
    </div>
  );
}
