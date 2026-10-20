import { useEffect } from 'react';
import { LegalDocumentLayout } from '../components/LegalDocumentLayout';
import { PRIVACY_POLICY } from '../legal-content';

export function PrivacyPolicyPage() {
  useEffect(() => {
    document.title = 'Privacy Policy — Buy N Build';
  }, []);

  return <LegalDocumentLayout document={PRIVACY_POLICY} />;
}

// Route module: the framework renders the default export for this path.
export default PrivacyPolicyPage;
