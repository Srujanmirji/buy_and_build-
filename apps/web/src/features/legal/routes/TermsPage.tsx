import type { MetaFunction } from 'react-router';
import { useEffect } from 'react';
import { LegalDocumentLayout } from '../components/LegalDocumentLayout';
import { TERMS_OF_SERVICE } from '../legal-content';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Terms of Service — Buy N Build',
    description: 'The terms for using Buy N Build.',
    url: pageUrl(matches, '/terms'),
  });

export function TermsPage() {
  useEffect(() => {
    document.title = 'Terms of Service — Buy N Build';
  }, []);

  return <LegalDocumentLayout document={TERMS_OF_SERVICE} />;
}

// Route module: the framework renders the default export for this path.
export default TermsPage;
