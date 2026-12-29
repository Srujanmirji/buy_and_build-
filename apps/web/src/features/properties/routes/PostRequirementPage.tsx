import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { postRequirement } from '../../../shared/api/requirements.api';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { getSession } from '../../../shared/stores/session.store';
import '../post-property.css';
import '../requirements.css';
import { RequirementForm } from '../components/requirements/RequirementForm';
import { clearRequirementDraft } from '../requirement-draft-storage';
import { EMPTY_REQUIREMENT_DRAFT, MAX_OPEN_REQUIREMENTS, toRequest } from '../requirement-form';

export const meta: MetaFunction = () => [
  { title: 'Post what you are looking for — Buy N Build' },
  // A form with nothing of its own to index.
  { name: 'robots', content: 'noindex' },
];

/**
 * "Post what you're looking for": a buyer or tenant describes the home they
 * want and approved agents, builders and owners with a live listing can answer.
 * Open to anyone to fill in; signing in is asked for when they send it.
 */
export function PostRequirementPage() {
  const [posted, setPosted] = useState<MyBuyerRequirement | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const signInResult = useRef<((signedIn: boolean) => void) | null>(null);

  const askToSignIn = () =>
    new Promise<boolean>((resolve) => {
      signInResult.current = resolve;
      setIsSigningIn(true);
    });
  const finishSignIn = (signedIn: boolean) => {
    setIsSigningIn(false);
    signInResult.current?.(signedIn);
    signInResult.current = null;
  };

  if (posted) {
    return (
      <div className="property-container property-post">
        <div className="requirements-page">
          <header>
            <h1 tabIndex={-1} ref={(heading) => heading?.focus()}>
              Your requirement is posted
            </h1>
            <p>
              In {posted.city}, approved agents, builders and owners with a live listing our team has checked can see it and respond.
              We notify you when someone does, and the responses collect under My requirements.
            </p>
          </header>
          <div className="requirements-actions">
            <Link to="/properties/requirements/mine" data-tone="primary">
              View my requirements
            </Link>
            <button
              type="button"
              onClick={() => {
                setPosted(null);
                setFormKey((key) => key + 1);
              }}
            >
              Post another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="property-container property-post">
      <div className="requirements-page">
        <header>
          <p className="property-post-eyebrow">For buyers and tenants · Free</p>
          <h1>Post what you are looking for</h1>
          <p>
            Describe the home you want once and let agents, builders and owners come to you. You can keep {MAX_OPEN_REQUIREMENTS}{' '}
            requirements open at a time.
          </p>
          <p>
            <Link className="requirements-link" to="/properties/requirements/mine">
              My requirements
            </Link>
          </p>
        </header>

        <RequirementForm
          key={formKey}
          initial={EMPTY_REQUIREMENT_DRAFT}
          keepsDraft
          submitLabel="Post requirement"
          busyLabel="Posting…"
          onSubmit={async (draft) => {
            if (!getSession() && !(await askToSignIn())) return;
            const created = await postRequirement(toRequest(draft));
            clearRequirementDraft();
            setPosted(created);
          }}
        />
      </div>

      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => finishSignIn(false)}
        title="Sign in to post your requirement"
        onSignedIn={() => finishSignIn(true)}
      />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PostRequirementPage;
export { RouteErrorBoundary as ErrorBoundary };
