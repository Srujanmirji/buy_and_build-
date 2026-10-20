import { Outlet } from 'react-router';
import { LoadingFallback } from '../../shared/components/LoadingFallback';
import { RequireAuth } from './RequireAuth';
import { useIsHydrated } from '../../shared/hooks/use-is-hydrated';

/**
 * The signed-in-only routes, as a layout rather than a wrapper per route.
 *
 * The session lives in the browser, so the server cannot tell whether this
 * visitor is signed in — guarding during the server render would send every
 * one of them to /auth. Nothing is decided until hydration.
 */
export default function RequireAuthLayout() {
  const isHydrated = useIsHydrated();

  if (!isHydrated) return <LoadingFallback />;

  return (
    <RequireAuth>
      <Outlet />
    </RequireAuth>
  );
}
