import { Outlet } from 'react-router';
import { LoadingFallback } from '../../shared/components/LoadingFallback';
import { RequireAuth } from './RequireAuth';
import { useIsHydrated } from '../../shared/hooks/use-is-hydrated';

/**
 * The verification team's page, which admins can open too. Like the admin
 * guard this only hides UI: every endpoint checks the role again.
 */
export default function RequireVerifierLayout() {
  const isHydrated = useIsHydrated();

  if (!isHydrated) return <LoadingFallback />;

  return (
    <RequireAuth role={['admin', 'verifier']}>
      <Outlet />
    </RequireAuth>
  );
}
