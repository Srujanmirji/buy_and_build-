import { useEffect } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useSession } from '../../../shared/stores/session.store';

/**
 * There is no separate agent sign-in any more.
 *
 * This page used to accept a phone or an email, ignore both, and navigate
 * straight into agent onboarding — the comment in it read "Integrated mock auth
 * entry". It authenticated nobody, which made the agent workspace the only role
 * in the app with no login behind it.
 *
 * An agent is a person with a Buy N Build account, not a different kind of
 * login, so this now hands over to the ordinary phone OTP sign-in and comes
 * back. The route is kept rather than deleted because it is linked from the
 * agent landing pages and may sit in someone's bookmarks.
 */
export function AgentLoginPage() {
  const session = useSession();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    document.title = 'Agent Sign In — Buy N Build';
  }, []);

  // Only same-site paths are honoured; an absolute URL here would be an open
  // redirect out of the app.
  const requested = searchParams.get('redirect');
  const safeRedirect =
    requested && requested.startsWith('/') && !requested.startsWith('//')
      ? requested
      : '/agent/dashboard';

  if (session) return <Navigate to={safeRedirect} replace />;

  return <Navigate to={`/auth?redirect=${encodeURIComponent(safeRedirect)}`} replace />;
}

// Route module: the framework renders the default export for this path.
export default AgentLoginPage;
