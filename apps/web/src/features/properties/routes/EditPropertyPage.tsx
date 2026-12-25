import { useState } from 'react';
import { useParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import { LoadingFallback } from '../../../shared/components/LoadingFallback';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { KeepOnRefusal } from '../../../shared/components/KeepOnRefusal';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { useIsHydrated } from '../../../shared/hooks/use-is-hydrated';
import '../post-property.css';
import { PostPropertyPage } from './PostPropertyPage';

export const meta: MetaFunction = () => [
  { title: 'Edit your listing - Buy N Build' },
  { name: 'robots', content: 'noindex' },
];

/**
 * A posted listing opened in the post form. The session lives in the browser,
 * so nothing is decided until hydration; signed out, the owner signs in over
 * the page and the form opens on the same address.
 */
export function EditPropertyPage() {
  const { listingId = '' } = useParams();
  const isHydrated = useIsHydrated();
  const [isSigningIn, setIsSigningIn] = useState(true);

  if (!isHydrated) return <LoadingFallback />;
  const signIn = (
    <div className="property-container property-post">
      <p className="property-post-lead">Sign in to edit your listing.</p>
      <button type="button" className="property-primary-button" onClick={() => setIsSigningIn(true)}>
        Sign in
      </button>
      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title="Sign in to edit your listing"
        onSignedIn={() => setIsSigningIn(false)}
      />
    </div>
  );

  return (
    <KeepOnRefusal signedOut={signIn}>
      <PostPropertyPage key={listingId} editListingId={listingId} />
    </KeepOnRefusal>
  );
}

// Route module: the framework renders the default export for this path.
export default EditPropertyPage;
export { RouteErrorBoundary as ErrorBoundary };
