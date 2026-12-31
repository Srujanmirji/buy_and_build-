import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { LoginForm } from '../components/LoginForm';
import { safeRedirect } from '../../../shared/lib/safe-redirect';
import type { StaffRole } from '@buybuild/contracts/types';
import { setSession, useSession, type SessionRole } from '../../../shared/stores/session.store';
import type { UserProfile } from '../../../shared/types/auth';

const AGENT_HOME = '/agent/dashboard';

export const meta = () => [
  { title: 'Agent / Promoter Login — Buy N Build' },
  {
    name: 'description',
    content: 'Agents and promoters: sign in to Buy N Build with your mobile number to manage your property listings.',
  },
];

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

  // Only same-site paths are honoured; see safeRedirect for the ones that look
  // same-site and are not.
  const destination = safeRedirect(searchParams.get('redirect')) ?? AGENT_HOME;

  if (session) return <Navigate to={destination} replace />;

  const handleLoginSuccess = (
    user: UserProfile,
    _isNewUser: boolean,
    role: SessionRole,
    staffRoles?: StaffRole[],
  ) => {
    setSession(user, role, staffRoles);
    navigate(destination, { replace: true });
  };

  return (
    <div
      className="py-10 sm:py-14 px-[min(1rem,5vw)] sm:px-6 lg:px-8 max-w-5xl mx-auto min-h-[70vh]"
      data-testid="agent-login-page"
    >
      <LoginForm audience="agent" onLoginSuccess={handleLoginSuccess} />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentLoginPage;
