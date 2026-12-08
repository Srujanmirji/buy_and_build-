import type { MetaFunction } from 'react-router';
import { useEffect } from 'react';
import { LegalDocumentLayout } from '../components/LegalDocumentLayout';
import { PRIVACY_POLICY } from '../legal-content';

export const meta: MetaFunction = () => [
  { title: 'Privacy Policy — Buy N Build' },
  { name: 'description', content: 'What Buy N Build collects, why, and how to control it.' },
];

export function PrivacyPolicyPage() {
  useEffect(() => {
    document.title = 'Privacy Policy — Buy N Build';
  }, []);

  return <LegalDocumentLayout document={PRIVACY_POLICY} />;
}

// Route module: the framework renders the default export for this path.
export default PrivacyPolicyPage;
