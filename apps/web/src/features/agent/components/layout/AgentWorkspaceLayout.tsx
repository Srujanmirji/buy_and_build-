import { Outlet } from 'react-router';
import { LoadingFallback } from '../../../../shared/components/LoadingFallback';
import { useIsHydrated } from '../../../../shared/hooks/use-is-hydrated';
import { AgentWorkspaceGuard } from './AgentWorkspaceGuard';

/**
 * The agent workspace's routes. The guard asks the server whether this account
 * is an approved agent, which it can only do once there is a session to send —
 * so, like the other two, it waits for hydration.
 */
export default function AgentWorkspaceLayout() {
  const isHydrated = useIsHydrated();

  if (!isHydrated) return <LoadingFallback />;

  return (
    <AgentWorkspaceGuard>
      <Outlet />
    </AgentWorkspaceGuard>
  );
}
