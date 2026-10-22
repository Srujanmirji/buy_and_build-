import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import { LoginForm } from '../components/LoginForm';
import { UserOnboardingWizard } from '../components/UserOnboardingWizard';
import { safeRedirect as safeRedirectPath } from '../../../shared/lib/safe-redirect';
import { setSession, type SessionRole } from '../../../shared/stores/session.store';
import type { UserProfile, BuyerRole } from '../../../shared/types/auth';

/** Where a returning user lands when nothing sent them here specifically. */
const DEFAULT_LANDING = '/account';

/**
 * Staff land at work, not in the shop.
 *
 * A driver opening the marketplace has to find their job list; an admin has to
 * find the console. `?redirect=` still wins, because that is where a guard
 * turned them away from.
 */
function landingFor(role: SessionRole): string {
  if (role === 'admin') return '/admin';
  // `driver` belongs here too, once `/driver` exists — see
  // docs/driver-app/ARCHITECTURE.md. Sending them to a route that is not
  // registered yet would be a 404 instead of a job list.
  return DEFAULT_LANDING;
}

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // The wizard asks for the role in step 1, so there is nothing to preselect
  // now that no pre-login path can choose one.
  const initialRole: BuyerRole = 'home_builder';

  const mode = searchParams.get('mode') || 'login';

  /**
   * The account role the server issued at sign-in.
   *
   * Held across the onboarding step, which finishes with a second
   * `setSession` — without this, completing onboarding would demote the user
   * back to `buyer`, which is the same bug one screen later.
   */
  const [accountRole, setAccountRole] = useState<SessionRole>('buyer');

  useEffect(() => {
    document.title =
      mode === 'onboarding'
        ? 'User Onboarding & Personalization — Buy N Build'
        : 'Sign In / Register — Buy N Build';
  }, [mode]);

  // Where RequireAuth sent the visitor from, so sign-in returns them there.
  // Only same-site paths are honoured — an absolute URL here would be an open
  // redirect straight out of the app.
  const safeRedirect = safeRedirectPath(searchParams.get('redirect'));

  // New account -> onboarding. Returning account -> straight on with it.
  // `replace` on both so the back button cannot land anyone on a sign-in page
  // they have already passed.
  const handleLoginSuccess = (
    signedInUser: UserProfile,
    isNewUser: boolean,
    role: SessionRole,
  ) => {
    // The server's role, not a default. Passing nothing here meant every
    // sign-in became a buyer however the account was actually set up, so the
    // admin console was reachable only through the dev-only login page.
    setAccountRole(role);
    setSession(signedInUser, role);
    if (isNewUser || !signedInUser.isOnboarded) {
      // Keep the way back: it is used once onboarding is done.
      setSearchParams(
        safeRedirect ? { mode: 'onboarding', redirect: safeRedirect } : { mode: 'onboarding' },
        { replace: true },
      );
      return;
    }
    navigate(safeRedirect ?? landingFor(role), { replace: true });
  };

  const handleCompleteOnboarding = (completedUser: UserProfile) => {
    setSession(completedUser, accountRole);
    navigate(safeRedirect ?? landingFor(accountRole), { replace: true });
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
          finishLabel={safeRedirect ? 'Continue where you left off →' : undefined}
        />
      )}

    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AuthPage;
