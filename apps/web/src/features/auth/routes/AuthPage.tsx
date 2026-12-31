import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import { LoginForm } from '../components/LoginForm';
import { BasicDetailsForm } from '../components/BasicDetailsForm';
import { safeRedirect as safeRedirectPath } from '../../../shared/lib/safe-redirect';
import { adminHomePath } from '../../../shared/lib/admin-host';
import type { StaffRole } from '@buybuild/contracts/types';
import { setSession, type SessionRole } from '../../../shared/stores/session.store';
import type { UserProfile } from '../../../shared/types/auth';

/** Where a returning user lands when nothing sent them here specifically. */
const DEFAULT_LANDING = '/account';

/**
 * Staff land at work, not in the shop.
 *
 * A driver opening the marketplace has to find their job list; an admin has to
 * find the console. `?redirect=` still wins, because that is where a guard
 * turned them away from.
 */
export function landingFor(role: SessionRole): string {
  if (role === 'admin') return adminHomePath(window.location.host) ?? DEFAULT_LANDING;
  if (role === 'verifier') return '/verify';
  // `driver` belongs here too, once `/driver` exists — see
  // docs/driver-app/ARCHITECTURE.md. Sending them to a route that is not
  // registered yet would be a 404 instead of a job list.
  return DEFAULT_LANDING;
}

export const meta = () => [
  { title: 'Sign In / Register — Buy N Build' },
  {
    name: 'description',
    content: 'Sign in to Buy N Build, or open an account, with your mobile number and a code we text you.',
  },
];

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const mode = searchParams.get('mode') || 'login';

  /**
   * The account role the server issued at sign-in.
   *
   * Held across the onboarding step, which finishes with a second
   * `setSession` — without this, completing onboarding would demote the user
   * back to `buyer`, which is the same bug one screen later.
   */
  const [accountRole, setAccountRole] = useState<SessionRole>('buyer');
  const [accountStaffRoles, setAccountStaffRoles] = useState<StaffRole[] | undefined>(undefined);

  useEffect(() => {
    document.title =
      mode === 'onboarding'
        ? 'A few details — Buy N Build'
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
    staffRoles?: StaffRole[],
  ) => {
    // The server's role, not a default. Passing nothing here meant every
    // sign-in became a buyer however the account was actually set up, so the
    // admin console was reachable only through the dev-only login page.
    setAccountRole(role);
    setAccountStaffRoles(staffRoles);
    setSession(signedInUser, role, staffRoles);
    if (isNewUser || !signedInUser.isOnboarded) {
      // Keep the way back: it is used once onboarding is done.
      setSearchParams(
        safeRedirect ? { mode: 'onboarding', redirect: safeRedirect } : { mode: 'onboarding' },
        { replace: true },
      );
      return;
    }
    const defaultLanding = staffRoles && staffRoles.length > 0 ? '/admin' : landingFor(role);
    navigate(safeRedirect ?? defaultLanding, { replace: true });
  };

  const handleCompleteOnboarding = (completedUser: UserProfile) => {
    setSession(completedUser, accountRole, accountStaffRoles);
    const defaultLanding =
      accountStaffRoles && accountStaffRoles.length > 0 ? '/admin' : landingFor(accountRole);
    navigate(safeRedirect ?? defaultLanding, { replace: true });
  };

  // Skipped is not finished: the account page keeps asking, gently.
  const handleSkip = () => navigate(safeRedirect ?? landingFor(accountRole), { replace: true });

  return (
    <div
      className="py-10 sm:py-14 px-[min(1rem,5vw)] sm:px-6 lg:px-8 max-w-5xl mx-auto min-h-[70vh]"
      data-testid="auth-page"
    >
      {mode === 'login' && <LoginForm onLoginSuccess={handleLoginSuccess} />}

      {mode === 'onboarding' && (
        <BasicDetailsForm
          onSaved={handleCompleteOnboarding}
          onSkip={handleSkip}
          continueLabel={safeRedirect ? 'Save and continue where you left off' : undefined}
        />
      )}

    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AuthPage;
