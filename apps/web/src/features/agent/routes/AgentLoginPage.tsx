import { useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { LoginForm } from '../../auth/components/LoginForm';
import { setSession, useSession, type SessionRole } from '../../../shared/stores/session.store';
import type { UserProfile } from '../../../shared/types/auth';

const AGENT_HOME = '/agent/dashboard';

/**
 * The agent and promoter login portal.
 *
 * Its own page because agents are paid and customers are not, so the client
 * wants the two doors kept apart. Underneath it is the same phone OTP as
 * `/auth` — one way to prove who you are, not two to secure.
 *
 * Signing in here does not make anybody an agent. Every account lands on the
 * workspace, and its guard asks the server: an approved agent gets in, anybody
 * else is told to apply or to wait on their application.
 */
export function AgentLoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    document.title = 'Agent / Promoter Login — Buy N Build';
  }, []);

  // Only same-site paths are honoured; an absolute URL here would be an open
  // redirect out of the app.
  const requested = searchParams.get('redirect');
  const destination =
    requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : AGENT_HOME;

  if (session) return <Navigate to={destination} replace />;

  const handleLoginSuccess = (user: UserProfile, _isNewUser: boolean, role: SessionRole) => {
    setSession(user, role);
    navigate(destination, { replace: true });
  };

  return (
    <div
      className="py-10 sm:py-14 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto min-h-[70vh]"
      data-testid="agent-login-page"
    >
      <LoginForm audience="agent" onLoginSuccess={handleLoginSuccess} />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentLoginPage;
