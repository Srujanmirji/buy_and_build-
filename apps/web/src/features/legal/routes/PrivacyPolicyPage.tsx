import type { MetaFunction } from 'react-router';
import { useEffect } from 'react';
import { LegalDocumentLayout } from '../components/LegalDocumentLayout';
import { PRIVACY_POLICY } from '../legal-content';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Privacy Policy — Buy N Build',
    description: 'What Buy N Build collects, why, and how to control it.',
    url: pageUrl(matches, '/privacy'),
  });

export function PrivacyPolicyPage() {
  useEffect(() => {
    document.title = 'Privacy Policy — Buy N Build';
  }, []);

  return <LegalDocumentLayout document={PRIVACY_POLICY} />;
}

// Route module: the framework renders the default export for this path.
export default PrivacyPolicyPage;
