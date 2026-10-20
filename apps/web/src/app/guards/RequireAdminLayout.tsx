import { Outlet } from 'react-router';
import { LoadingFallback } from '../../shared/components/LoadingFallback';
import { RequireAuth } from './RequireAuth';
import { useIsHydrated } from '../../shared/hooks/use-is-hydrated';

/**
 * The admin console's routes. Same reasoning as RequireAuthLayout, with the
 * role checked as well — and, as that guard's own comment says, this hides UI
 * and does not protect data: every admin endpoint re-checks the role.
 */
export default function RequireAdminLayout() {
  const isHydrated = useIsHydrated();

  if (!isHydrated) return <LoadingFallback />;

  return (
    <RequireAuth role="admin">
      <Outlet />
    </RequireAuth>
  );
}
