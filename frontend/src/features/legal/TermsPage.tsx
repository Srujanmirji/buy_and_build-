import { useEffect } from 'react';
import { LegalDocumentLayout } from './components/LegalDocumentLayout';
import { TERMS_OF_SERVICE } from './legalContent';

export function TermsPage() {
  useEffect(() => {
    document.title = 'Terms of Service — Buy N Build';
  }, []);

  return <LegalDocumentLayout document={TERMS_OF_SERVICE} />;
}

// Route module: the framework renders the default export for this path.
export default TermsPage;
