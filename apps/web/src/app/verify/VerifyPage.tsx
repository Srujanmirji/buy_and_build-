import { SellerKycQueue } from '../../features/admin/components/SellerKycQueue';
import { ProviderCheckQueue } from '../../features/services/components/ProviderCheckQueue';

export const meta = () => [
  { title: 'Verification — Buy N Build' },
  { name: 'robots', content: 'noindex' },
];

/** What the verification team checks: applications, and businesses' evidence. */
export default function VerifyPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-10" data-testid="verify-page">
      <h1 className="sr-only">Verification</h1>
      <SellerKycQueue showDesignations={false} />
      <ProviderCheckQueue />
    </div>
  );
}
