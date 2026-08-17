import { useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import { LoginForm } from './components/LoginForm';
import { UserOnboardingWizard } from './components/UserOnboardingWizard';
import { setSession } from '../../lib/sessionStore';
import type { UserProfile, BuyerRole } from './types';

/** Where a returning user lands when nothing sent them here specifically. */
const DEFAULT_LANDING = '/account';

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // The wizard asks for the role in step 1, so there is nothing to preselect
  // now that no pre-login path can choose one.
  const initialRole: BuyerRole = 'home_builder';

  const mode = searchParams.get('mode') || 'login';

  useEffect(() => {
    document.title =
      mode === 'onboarding'
        ? 'User Onboarding & Personalization — Buy N Build'
        : 'Sign In / Register — Buy N Build';
  }, [mode]);

  // Where RequireAuth sent the visitor from, so sign-in returns them there.
  // Only same-site paths are honoured — an absolute URL here would be an open
  // redirect straight out of the app.
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;

  // New account -> onboarding. Returning account -> straight on with it.
  // `replace` on both so the back button cannot land anyone on a sign-in page
  // they have already passed.
  const handleLoginSuccess = (signedInUser: UserProfile, isNewUser: boolean) => {
    setSession(signedInUser);
    if (isNewUser || !signedInUser.isOnboarded) {
      setSearchParams({ mode: 'onboarding' }, { replace: true });
      return;
    }
    navigate(safeRedirect ?? DEFAULT_LANDING, { replace: true });
  };

  const handleCompleteOnboarding = (completedUser: UserProfile) => {
    setSession(completedUser);
    navigate(safeRedirect ?? DEFAULT_LANDING, { replace: true });
  };

  const handleBackToLogin = () => {
    setSearchParams({ mode: 'login' });
  };

  return (
    <div
      className="py-10 sm:py-14 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto min-h-[70vh]"
      data-testid="auth-page"
    >
      {mode === 'login' && <LoginForm onLoginSuccess={handleLoginSuccess} />}

      {mode === 'onboarding' && (
        <UserOnboardingWizard
          initialRole={initialRole}
          onCompleteOnboarding={handleCompleteOnboarding}
          onBackToLogin={handleBackToLogin}
        />
      )}

    </div>
  );
}
